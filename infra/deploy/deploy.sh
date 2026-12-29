#!/bin/bash
# 서버에서 root로 돈다. 배포 워크플로가 SSM으로 보내 실행한다. (DEPLOYMENT.md 3-5, 6절)
# 사용법: deploy.sh <앱 이미지> <기본 출처> <공개 키 ID> <버킷> <keep|apex|cloudfront|bootstrap> <실행 번호>
# 출력이 공개 레포의 워크플로 로그에 남는다. 비밀값과 앱 로그를 찍지 않는다.
set -euo pipefail
cd "$(dirname "$0")"

umask 077
# Compose가 설정 파일보다 셸 환경을 우선하므로 이전 주소 복원을 방해하지 않게 한다.
unset APP_IMAGE FRONTEND_ORIGIN GALLERY_CDN_KEY_PAIR_ID S3_BUCKET
IMAGE=$1
DEFAULT_ORIGIN=$2
KEY_PAIR_ID=$3
S3_BUCKET=$4
REGION=ap-northeast-2

# SSM 전달이 지연되면 새 배포 뒤에 이전 명령이 올 수 있다. 파일 교체 전부터 워크플로가 잠근다.
[[ $6 =~ ^[1-9][0-9]*$ ]] || exit 1
if [[ -f .deploy-run ]]; then
  last=$(<.deploy-run)
  [[ $last =~ ^[1-9][0-9]*$ && $6 -ge $last ]] || exit 1
fi
printf '%s\n' "$6" >.deploy-run

# AL2023 기본 Python으로 Actuator의 최상위 상태를 읽는다. 앱을 바꾸기 전에 확인한다.
python3 -I -c 'import json'

APEX=https://khuhackhu.kr
previous=
if [[ -f .env ]]; then
  previous=$(awk -F= '
    NF != 2 || $2 == "" || seen[$1]++ { exit 1 }
    $1 == "FRONTEND_ORIGIN" { print $2 }
    END { if (!seen["APP_IMAGE"] || !seen["GALLERY_CDN_KEY_PAIR_ID"] || !seen["S3_BUCKET"]) exit 1 }
  ' .env)
  [[ $previous == "$DEFAULT_ORIGIN" || $previous == "$APEX" ]] || exit 1
fi
case $5 in
  keep) FRONTEND_ORIGIN=${previous:?마지막 정상 설정이 없습니다. infra/DOMAIN.md를 확인하세요.} ;;
  apex)
    [[ -n $previous ]] && grep -Fxq "APP_IMAGE=$IMAGE" .env || exit 1
    FRONTEND_ORIGIN=$APEX ;;
  cloudfront)
    [[ -n $previous && -f compose.yaml && -f app.env && -f db.env ]] || exit 1
    FRONTEND_ORIGIN=$DEFAULT_ORIGIN ;;
  bootstrap)
    # 운영 서버에서 정상 설정을 잃었을 때 새 설치로 덮어쓰지 않는다.
    [[ ! -e .env && ! -e app.env && ! -e db.env && ! -e .env.new ]] || exit 1
    containers=$(docker ps -aq --filter label=com.docker.compose.project=hackhu-hp)
    [[ -z $containers ]] || exit 1
    FRONTEND_ORIGIN=$DEFAULT_ORIGIN ;;
  *) exit 1 ;;
esac

secret() {
  aws secretsmanager get-secret-value --region "$REGION" --secret-id "hackhu-hp/$1" \
    --query SecretString --output text
}

# compose env 파일에서 작은따옴표 안은 그대로 읽혀서 PEM 줄바꿈과 $가 보존된다.
line() {
  case $2 in *"'"*)
    echo "$1 값에 작은따옴표가 있어 쓸 수 없습니다." >&2
    exit 1
    ;;
  esac
  printf "%s='%s'\n" "$1" "$2"
}

required() {
  local v
  v=$(secret "$2")
  if [ -z "$v" ]; then
    echo "$1 값이 비어 있습니다." >&2
    exit 1
  fi
  line "$1" "$v"
}

# 처음 관리자를 만든 뒤에는 값을 비워 두므로 없어도 멈추지 않는다. (DEPLOYMENT.md 4절)
# 시크릿 자체는 Terraform이 관리해 지우지 않고 값을 공백으로 바꾸는 경우도 빈 값으로 본다.
optional() {
  local v
  v=$(secret "$2" 2>/dev/null) || v=""
  if [ -n "${v//[[:space:]]/}" ]; then
    line "$1" "$v"
  else
    echo "$1 없음, 넘기지 않습니다." >&2
  fi
}

write_settings() {
  cat >.env.new <<EOF
APP_IMAGE=$IMAGE
FRONTEND_ORIGIN=$FRONTEND_ORIGIN
GALLERY_CDN_KEY_PAIR_ID=$KEY_PAIR_ID
S3_BUCKET=$S3_BUCKET
EOF
}

health_up() {
  # 정상 응답에도 groups가 포함될 수 있다. 하위 구성 요소의 상태로 판단하지 않는다.
  curl -qs --max-time 3 -w '\n%{http_code}' http://127.0.0.1:8080/actuator/health |
    python3 -I -c '
import json, sys
body, _, code = sys.stdin.buffer.read().rpartition(b"\n")
try:
    health = json.loads(body) if code == b"200" else None
except ValueError:
    sys.exit(1)
sys.exit(not (isinstance(health, dict) and health.get("status") == "UP"))
'
}

# 브라우저와 같이 자격 증명, JSON과 인증 헤더를 허용하는 출처 하나를 요구한다.
preflight() {
  curl -qs --max-time 3 -o /dev/null -D - -w '%{http_code}' -X OPTIONS \
    -H "Origin: $1" -H "Access-Control-Request-Method: POST" \
    -H "Access-Control-Request-Headers: content-type,authorization" \
    http://127.0.0.1:8080/api/v1/auth/signup |
    awk -v origin="$1" '
      /:/ {
        name = tolower(substr($0, 1, index($0, ":") - 1))
        sub(/^[^:]+:[ \t]*/, "")
        sub(/[ \t\r]+$/, "")
        if (name == "access-control-allow-origin" && $0 == origin) matched++
        if (name == "access-control-allow-credentials" && $0 == "true") credentials++
        if (name == "access-control-allow-methods" && $0 ~ /(^|,)[ \t]*POST[ \t]*(,|$)/) post++
        if (name == "access-control-allow-headers") {
          if (tolower($0) ~ /(^|,)[ \t]*content-type[ \t]*(,|$)/) content++
          if (tolower($0) ~ /(^|,)[ \t]*authorization[ \t]*(,|$)/) auth++
        }
        count[name]++
      }
      END {
        exit !($0 == "200" && matched && count["access-control-allow-origin"] == 1 &&
          credentials && count["access-control-allow-credentials"] == 1 && post && content && auth)
      }'
}

healthy() {
  for _ in $(seq 36); do
    if health_up && preflight "$1"; then
      return 0
    fi
    sleep 5
  done
  return 1
}

if [[ $5 == cloudfront ]]; then
  # 최신 이미지가 실패했을 수 있다. 마지막 정상 이미지와 설정을 그대로 두고 출처 한 줄만 바꾼다.
  sed "s|^FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=$DEFAULT_ORIGIN|" .env >.env.new
else
  {
    required DATABASE_PASSWORD database-password
    required JWT_SECRET jwt-secret
    required GALLERY_CDN_PRIVATE_KEY gallery-cdn-private-key
    optional INITIAL_ADMIN_EMAIL initial-admin-email
    optional INITIAL_ADMIN_NAME initial-admin-name
    optional INITIAL_ADMIN_PASSWORD initial-admin-password
  } >app.env.new
  required POSTGRES_PASSWORD postgres-password >db.env.new
  mv app.env.new app.env
  mv db.env.new db.env

  write_settings

  aws ecr get-login-password --region "$REGION" |
    docker login --username AWS --password-stdin "${IMAGE%%/*}" >/dev/null
  docker compose --env-file .env.new pull --quiet app

  # DB는 없을 때만 띄운다. 이미 떠 있으면 설정이 바뀌어도 다시 만들지 않는다.
  docker compose --env-file .env.new up -d --no-recreate --wait db

  # 앱은 슈퍼유저가 아닌 전용 계정으로 붙는다. 비밀번호는 명령줄에 싣지 않고 환경 변수로 넘긴다. (DEPLOYMENT.md 3-1)
  PGPW=$(secret database-password)
  export PGPW
  docker compose --env-file .env.new exec -T -e PGPW db psql -U postgres -v ON_ERROR_STOP=1 -q <<'SQL'
\getenv pw PGPW
SELECT format('CREATE ROLE hackhu LOGIN PASSWORD %L', :'pw')
  WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hackhu') \gexec
SELECT 'CREATE DATABASE hackhu OWNER hackhu'
  WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hackhu') \gexec
SQL
  unset PGPW
fi

# 같은 이미지로 주소만 바꿀 때도 이전 설정 전체를 남긴다.
if docker compose --env-file .env.new up -d --no-deps --pull never app && healthy "$FRONTEND_ORIGIN" && mv .env.new .env; then
  echo "배포 완료"
  if [[ $5 != cloudfront ]]; then
    docker image prune -af --filter "until=168h" >/dev/null || true
  fi
  exit 0
fi

echo "앱 배포 실패. 앱 로그는 CloudWatch /hackhu-hp/app에서 본다." >&2
if [[ ! -f .env ]]; then
  echo "되돌릴 이전 설정이 없습니다." >&2
  exit 1
fi
if docker compose --env-file .env up -d --no-deps --pull never app && healthy "$previous"; then
  echo "이전 이미지와 주소로 되돌렸습니다." >&2
else
  echo "이전 설정으로도 복구에 실패했습니다." >&2
fi
exit 1
