#!/bin/bash
# 서버에서 root로 돈다. 배포 워크플로가 SSM으로 compose.yaml과 함께 보내 실행한다. (DEPLOYMENT.md 3-5, 6절)
# 사용법: deploy.sh <앱 이미지> <기본 출처> <공개 키 ID> <버킷> <keep|apex|cloudfront> <실행 번호>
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
  keep) FRONTEND_ORIGIN=${previous:?첫 배포에는 주소를 지정해야 합니다.} ;;
  apex) FRONTEND_ORIGIN=$APEX ;;
  cloudfront) FRONTEND_ORIGIN=$DEFAULT_ORIGIN ;;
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

healthy() {
  for _ in $(seq 36); do
    # 앱이 떠도 Spring의 출처 설정이 틀리면 가입과 인증을 할 수 없다. 데이터 없는 사전 요청만 보낸다.
    if curl -fs --max-time 3 -o /dev/null http://127.0.0.1:8080/actuator/health &&
      curl -fs --max-time 3 -o /dev/null -X OPTIONS -H "Origin: $1" \
        -H "Access-Control-Request-Method: POST" http://127.0.0.1:8080/api/v1/auth/signup; then
      return 0
    fi
    sleep 5
  done
  return 1
}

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

# 같은 이미지로 주소만 바꿀 때도 이전 설정 전체를 남긴다.
if docker compose --env-file .env.new up -d --no-deps app && healthy "$FRONTEND_ORIGIN" && mv .env.new .env; then
  echo "배포 완료: ${IMAGE##*:}"
  docker image prune -af --filter "until=168h" >/dev/null || true
  exit 0
fi

echo "앱 배포 실패. 앱 로그는 CloudWatch /hackhu-hp/app에서 본다." >&2
if [[ ! -f .env ]]; then
  echo "되돌릴 이전 설정이 없습니다." >&2
  exit 1
fi
if docker compose --env-file .env up -d --no-deps app && healthy "$previous"; then
  echo "이전 이미지와 주소로 되돌렸습니다." >&2
else
  echo "이전 설정으로도 복구에 실패했습니다." >&2
fi
exit 1
