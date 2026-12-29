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
  secretsmanager|ecr) [[ -z ${recovering:-} ]] || exit 1; echo fixture ;;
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
if [[ -f source && $(<source) == .env ]]; then unset fail; fi
case "${!#}" in
  */actuator/health)
    case ${fail:-} in
      health) exit 28 ;;
      health301|health302) printf '{"status":"UP"}\n%s' "${fail#health}" ;;
      unknown) printf '{"status":"UNKNOWN"}\n200' ;;
      nested) printf '{"status":"DOWN","details":{"status":"UP"}}\n200' ;;
      malformed) printf '<html>UP</html>\n200' ;;
      *) printf '{"groups":["liveness","readiness"],"status":"UP"}\n200' ;;
    esac ;;
  */auth/signup)
    origin=$(sed -n 's/^FRONTEND_ORIGIN=//p' active)
    [[ $* == *"Origin: $origin"* && $* == *"Access-Control-Request-Method: POST"* &&
       $* == *"Access-Control-Request-Headers: content-type,authorization"* ]] || exit 1
    code=200 methods='GET,POST,PUT,DELETE' headers='Authorization, Content-Type' credentials=true
    case ${fail:-} in
      cors403|cors301|cors302) code=${fail#cors} ;;
      wrong) origin=https://example.invalid ;;
      wildcard) origin='*' ;;
      credentials) credentials=false ;;
      methods) methods='GET, XPOST' ;;
      headers) headers='Authorization' ;;
      auth) headers='content-type' ;;
      duplicate) printf 'access-control-allow-origin: %s\r\n' "$origin" ;;
    esac
    printf 'HTTP/1.1 %s\r\n' "$code"
    [[ ${fail:-} == missing ]] || printf 'access-control-allow-origin: %s\r\n' "$origin"
    printf 'Access-Control-Allow-Credentials: %s\r\n' "$credentials"
    printf 'Access-Control-Allow-Methods: %s\r\n' "$methods"
    printf 'Access-Control-Allow-Headers: %s\r\n\r\n%s' "$headers" "$code"
    [[ ${fail:-} != truncated ]] ;;
  */robots.txt)
    [[ ${!#} != "${robots_error:-}/robots.txt" ]] || { printf '403 application/xml'; exit 0; }
    printf 'User-agent: *\nDisallow: /\n200 text/plain' ;;
  https://www.khuhackhu.kr/) printf '301 %s/' "${redirect:-$new}" ;;
  */api/v1/users/me)
    [[ -z ${target:-} || ${!#} == "$target/api/v1/users/me" ]] || exit 1
    printf '%s ' "${api:-401}" ;;
  "$old/"|"$new/") printf '200 '; [[ ${fail:-} != tls ]] ;;
  *) exit 1 ;;
esac
SH
cat >bin/docker <<'SH'
#!/bin/bash
if [[ $1 == ps ]]; then echo "${existing:-}"; exit 0; fi
if [[ $1 == login ]]; then cat >/dev/null; exit 0; fi
[[ $1 == compose && $2 == --env-file ]] || exit 1
case $4 in
  pull) [[ ${fail:-} != pull ]] ;;
  up)
    if [[ ${!#} == app ]]; then
      [[ $* == *"--pull never"* ]] || exit 1
      cp "$3" active
      echo "$3" >>starts
      echo "$3" >source
      ! grep -q '^APP_IMAGE=broken$' active || exit 1
      [[ ${fail:-} != start || $3 == .env ]]
    fi ;;
  exec) cat >/dev/null ;;
esac
SH
printf '#!/bin/bash\nexit 0\n' >bin/sleep
# 실패 조건을 확인하는 데 한 번이면 충분하다.
printf '#!/bin/bash\necho 1\n' >bin/seq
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
[[ $(target=$new check apex) == "$old" ]]
[[ $(target=$old check cloudfront) == "$old" ]]
[[ $(push=failure fail=tls api=503 check bootstrap) == "$old" ]]
GITHUB_EVENT_NAME=push reject check bootstrap
GITHUB_EVENT_NAME=push reject check cloudfront
head=stale reject check bootstrap
head=stale reject check cloudfront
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
for host in "$old" "$new" https://www.khuhackhu.kr; do
  robots_error="$host" reject check apex
done
for mode in apex cloudfront; do
  for code in 200 301 302 403 503; do
    api=$code reject check "$mode"
  done
done
fail=tls reject check apex
# 새 주소가 준비되지 않았거나 apply가 실패해도 기본 주소로 돌아갈 수 있다.
[[ $(origins="[\"$old\"]" result=failure push=failure redirect=broken check cloudfront) == "$old" ]]

deploy() { bash deploy.sh "$1" "$old" fixture fixture "$2" "$3" >/dev/null; }
verify() {
  cmp -s active .env
  grep -Fxq "APP_IMAGE=$1" active
  grep -Fxq "FRONTEND_ORIGIN=$2" active
}
reject deploy first keep 1
reject deploy first cloudfront 2
reject deploy first apex 3
existing=app reject deploy first bootstrap 4
deploy first bootstrap 5
verify first "$old"
reject deploy first bootstrap 6
deploy second keep 7
verify second "$old"
fail=pull reject deploy third keep 8
verify second "$old"
fail=start reject deploy third keep 9
verify second "$old"
# 이전 실행의 이미지로는 전환하지 않는다. 같은 이미지에서 출처만 바꾼 뒤 실패해도 복구한다.
reject deploy first apex 10
for reason in health health301 health302 unknown nested malformed cors403 cors301 cors302 missing wrong wildcard \
  duplicate credentials methods headers auth truncated; do
  : >starts
  fail=$reason reject deploy second apex 11
  [[ $(cat starts) == $'.env.new\n.env' ]]
  verify second "$old"
done
deploy second apex 12
deploy third keep 13
verify third "$new"
reject deploy second cloudfront 12
fail=wrong reject deploy previous cloudfront 14
verify third "$new"
# 최신 이미지 자체가 실패해도 주소만 복귀할 수 있어야 한다.
reject deploy broken keep 15
verify third "$new"
for code in 200 302 503; do
  api=$code reject check cloudfront
  verify third "$new"
done
recovering=yes fail=pull deploy broken cloudfront 16
verify third "$old"
reject deploy broken keep 15
deploy fourth keep 17
verify fourth "$old"
# 이미 설정한 서버에서 마지막 정상 파일이 사라진 경우 초기화하지 않는다.
mv .env saved
for mode in keep apex cloudfront bootstrap; do reject deploy fifth "$mode" 18; done
mv saved .env
verify fourth "$old"
printf 'FRONTEND_ORIGIN=%s\n' "$new" >>.env
reject deploy sixth keep 19
echo '최초 설치, 주소 전환, 응답 오류, 마지막 정상 이미지 복구와 후속 배포 검사 통과'
