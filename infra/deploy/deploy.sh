#!/bin/bash
# 서버에서 root로 돈다. 배포 워크플로가 SSM으로 compose.yaml과 함께 보내 실행한다. (DEPLOYMENT.md 3-5, 6절)
# 사용법: deploy.sh <앱 이미지> <FRONTEND_ORIGIN> <GALLERY_CDN_KEY_PAIR_ID> <S3_BUCKET>
# 출력이 공개 레포의 워크플로 로그에 남는다. 비밀값과 앱 로그를 찍지 않는다.
set -euo pipefail
cd "$(dirname "$0")"

IMAGE=$1
FRONTEND_ORIGIN=$2
KEY_PAIR_ID=$3
S3_BUCKET=$4
REGION=ap-northeast-2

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
  cat >.env <<EOF
APP_IMAGE=$1
FRONTEND_ORIGIN=$FRONTEND_ORIGIN
GALLERY_CDN_KEY_PAIR_ID=$KEY_PAIR_ID
S3_BUCKET=$S3_BUCKET
EOF
}

healthy() {
  for _ in $(seq 36); do
    if curl -fs -o /dev/null http://127.0.0.1:8080/actuator/health; then
      return 0
    fi
    sleep 5
  done
  return 1
}

umask 077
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

PREV=$(sed -n 's/^APP_IMAGE=//p' .env 2>/dev/null || true)
write_settings "$IMAGE"

aws ecr get-login-password --region "$REGION" |
  docker login --username AWS --password-stdin "${IMAGE%%/*}" >/dev/null
docker compose pull --quiet app

# DB는 없을 때만 띄운다. 이미 떠 있으면 설정이 바뀌어도 다시 만들지 않는다.
docker compose up -d --no-recreate --wait db

# 앱은 슈퍼유저가 아닌 전용 계정으로 붙는다. 비밀번호는 명령줄에 싣지 않고 환경 변수로 넘긴다. (DEPLOYMENT.md 3-1)
PGPW=$(secret database-password)
export PGPW
docker compose exec -T -e PGPW db psql -U postgres -v ON_ERROR_STOP=1 -q <<'SQL'
\getenv pw PGPW
SELECT format('CREATE ROLE hackhu LOGIN PASSWORD %L', :'pw')
  WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hackhu') \gexec
SELECT 'CREATE DATABASE hackhu OWNER hackhu'
  WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hackhu') \gexec
SQL
unset PGPW

docker compose up -d --no-deps app
if healthy; then
  echo "배포 완료: ${IMAGE##*:}"
  docker image prune -af --filter "until=168h" >/dev/null || true
  exit 0
fi

echo "헬스체크 실패. 앱 로그는 CloudWatch /hackhu-hp/app에서 본다." >&2
if [ -z "$PREV" ] || [ "$PREV" = "$IMAGE" ]; then
  echo "되돌릴 이전 이미지가 없습니다." >&2
  exit 1
fi
write_settings "$PREV"
docker compose up -d --no-deps app
if healthy; then
  echo "이전 이미지로 되돌렸습니다: ${PREV##*:}" >&2
else
  echo "이전 이미지로도 헬스체크를 통과하지 못했습니다: ${PREV##*:}" >&2
fi
exit 1
