#!/usr/bin/env bash
# 복사본과 가짜 명령만 쓴다. 실제 AWS, 서버, 도커나 네트워크 없이 배포 순서를 재현한다.
set -euo pipefail
dir=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$dir"/{deploy.sh,check-origin.sh,compose.yaml} "$work"
cd "$work"
mkdir bin
export PATH="$work/bin:/usr/bin:/bin"
export GITHUB_EVENT_NAME=workflow_dispatch GITHUB_SHA=current GITHUB_REPOSITORY=test/test
export old=https://test.cloudfront.net new=https://khuhackhu.kr

cat >bin/aws <<'SH'
#!/bin/bash
case "$1" in
  cloudfront) printf '{"DistributionList":{"Items":[%s]}}' "$distributions" ;;
  s3api) printf '{"CORSRules":[{"AllowedMethods":["PUT"],"AllowedHeaders":["*"],"AllowedOrigins":%s}]}' "$origins" ;;
  secretsmanager|ecr) echo fixture ;;
  *) exit 1 ;;
esac
SH
cat >bin/gh <<'SH'
#!/bin/bash
case "$1" in
  run)
    [[ $* == *deploy.yml* ]] && result=${push:-success}
    printf '[{"headSha":"%s","status":"completed","conclusion":"%s"}]' "${apply:-current}" "${result:-success}" ;;
  api) echo "${head:-current}" ;;
  *) exit 1 ;;
esac
SH
cat >bin/curl <<'SH'
#!/bin/bash
case "${!#}" in
  */actuator/health) [[ ${fail:-} != health || $(cat source) == .env ]] ;;
  */auth/signup)
    [[ $* == *"Origin: $(sed -n 's/^FRONTEND_ORIGIN=//p' active)"* ]] || exit 1
    [[ ${fail:-} != cors || $(cat source) == .env ]] ;;
  https://www.khuhackhu.kr/) printf '301 %s/' "${redirect:-$new}" ;;
  */api/v1/users/me) printf '%s ' "${api:-401}" ;;
  "$old/"|"$new/") printf '200 '; [[ ${fail:-} != tls ]] ;;
  *) exit 1 ;;
esac
SH
cat >bin/docker <<'SH'
#!/bin/bash
if [[ $1 == login ]]; then cat >/dev/null; exit 0; fi
[[ $1 == compose && $2 == --env-file ]] || exit 1
case $4 in
  pull) [[ ${fail:-} != pull ]] ;;
  up)
    if [[ ${!#} == app ]]; then
      cp "$3" active
      echo "$3" >source
      [[ ${fail:-} != start || $3 == .env ]]
    fi ;;
  exec) cat >/dev/null ;;
esac
SH
printf '#!/bin/bash\nexit 0\n' >bin/sleep
chmod +x bin/*

reject() {
  if "$@" >/dev/null 2>&1; then
    echo "중단해야 할 실행이 성공했습니다. 테스트 ${BASH_LINENO[0]}" >&2
    exit 1
  fi
}

export distributions='{"Comment":"hackhu-hp","DomainName":"test.cloudfront.net","Enabled":true,"Status":"Deployed",
  "Aliases":{"Items":["www.khuhackhu.kr","khuhackhu.kr"]},
  "ViewerCertificate":{"SSLSupportMethod":"sni-only","MinimumProtocolVersion":"TLSv1.2_2021","ACMCertificateArn":"arn:aws:acm:us-east-1:fixture"}}'
export origins="[\"$new\",\"$old\"]"
check() { bash check-origin.sh "$1" fixture; }
[[ $(check apex) == "$old" ]]
[[ $(GITHUB_EVENT_NAME=push check keep) == "$old" ]]
GITHUB_EVENT_NAME=push reject check apex
head=stale reject check keep
head=stale reject check apex
apply=stale reject check apex
result=failure reject check apex
push=failure reject check apex
distributions="$distributions,$distributions" reject check apex
distributions=${distributions/Deployed/InProgress} reject check apex
distributions=${distributions/www/bad} reject check apex
distributions=${distributions/TLSv1.2_2021/TLSv1} reject check apex
origins="[\"$old\"]" reject check apex
origins="[\"$new\"]" reject check cloudfront
redirect=https://example.invalid reject check apex
api=200 reject check apex
fail=tls reject check apex
# 새 주소가 준비되지 않았거나 apply가 실패해도 기본 주소로 돌아갈 수 있다.
[[ $(origins="[\"$old\"]" result=failure redirect=broken api=503 check cloudfront) == "$old" ]]

deploy() { bash deploy.sh "$1" "$old" fixture fixture "$2" "$3" >/dev/null; }
verify() {
  cmp -s active .env
  grep -Fxq "APP_IMAGE=$1" active
  grep -Fxq "FRONTEND_ORIGIN=$2" active
}
reject deploy first keep 1
deploy first cloudfront 2
deploy second keep 3
verify second "$old"
fail=pull reject deploy third apex 4
verify second "$old"
fail=start reject deploy third apex 5
verify second "$old"
# 같은 이미지에서 주소만 바꾸다가 실패해도 직전 출처로 돌아간다.
fail=health reject deploy second apex 6
verify second "$old"
fail=cors reject deploy second apex 6
verify second "$old"
deploy second apex 7
deploy third keep 8
verify third "$new"
reject deploy second cloudfront 7
fail=health reject deploy fourth cloudfront 9
verify third "$new"
deploy fourth keep 10
verify fourth "$new"
deploy fourth cloudfront 11
deploy fifth keep 12
verify fifth "$old"
printf 'FRONTEND_ORIGIN=%s\n' "$new" >>.env
reject deploy sixth keep 13
echo '주소 선택, 배포 중단, 자동 복구와 후속 배포 검사 통과'
