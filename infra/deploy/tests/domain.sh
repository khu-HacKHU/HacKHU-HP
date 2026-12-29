#!/usr/bin/env bash
# 복사본과 가짜 명령만 쓴다. 실제 AWS, 서버, 도커나 네트워크 없이 배포 순서를 재현한다.
set -euo pipefail
dir=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$dir"/{deploy.sh,deploy-mode.sh,check-origin.sh,compose.yaml} "$work"
cd "$work"
mkdir bin
export PATH="$work/bin:/usr/bin:/bin"
export GITHUB_EVENT_NAME=repository_dispatch GITHUB_SHA=current GITHUB_REPOSITORY=test/test
export GITHUB_REF=refs/heads/develop GITHUB_EVENT_PATH="$work/event.json" GITHUB_RUN_ATTEMPT=1
export GITHUB_ACTOR=operator GITHUB_ACTOR_ID=7 GITHUB_TRIGGERING_ACTOR=operator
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
    if [[ $* == *deploy.yml* ]]; then
      [[ $* == *'--event push'* ]] || exit 1
      case ${push_status:-} in error) exit 1 ;; missing) echo '[]'; exit 0 ;; esac
      sha=${push_sha:-$GITHUB_SHA}
      result=${push:-success}
      status=${push_status:-completed}
    else
      sha=${apply:-$GITHUB_SHA}
    fi
    printf '[{"headSha":"%s","status":"%s","conclusion":"%s"}]' "$sha" "${status:-completed}" "${result:-success}" ;;
  api)
    case "$2" in
      repos/test/test/collaborators/operator/permission)
        [[ ${permission:-} != error ]] || exit 1
        printf '{"permission":"%s","user":{"type":"%s","login":"%s","id":%s}}' \
          "${permission-admin}" "${user_type-User}" "${user_login-operator}" "${user_id-7}" ;;
      repos/test/test/git/ref/heads/develop) echo "${head:-current}" ;;
      *) exit 1 ;;
    esac ;;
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
event() {
  local default_action=
  if [[ $GITHUB_EVENT_NAME == repository_dispatch ]]; then default_action="deploy-$1"; fi
  # 요청자가 임의로 보낸 값은 배포 방식과 권한에 반영하지 않는다.
  jq -n --arg action "${action-$default_action}" --arg type "${sender_type-User}" '
    {sender: {type:$type, login:"operator", id:7}, client_payload: {origin:"bootstrap", permission:"admin"}}
    | if $action == "" then . else .action = $action end' >"$GITHUB_EVENT_PATH"
}
check() { event "$1"; bash check-origin.sh "$1" fixture; }

for trigger in push workflow_dispatch; do
  [[ $(GITHUB_EVENT_NAME=$trigger permission=error check keep) == "$old" ]]
  [[ $(GITHUB_EVENT_NAME=$trigger GITHUB_RUN_ATTEMPT=2 check keep) == "$old" ]]
  GITHUB_EVENT_NAME=$trigger action=deploy-apex reject check keep
  for mode in apex cloudfront bootstrap; do GITHUB_EVENT_NAME=$trigger reject check "$mode"; done
done
# 수동 keep이 대기 중인 push보다 먼저 서버의 실행 번호를 올리면 push를 재시도할 수 없다.
for state in pending queued waiting in_progress missing error; do
  push_status=$state GITHUB_EVENT_NAME=workflow_dispatch reject check keep
  push_status=$state reject check apex
done
GITHUB_EVENT_NAME=workflow_dispatch push_sha=stale reject check keep
push_sha=stale reject check apex
for outcome in failure cancelled; do
  [[ $(GITHUB_EVENT_NAME=workflow_dispatch push=$outcome check keep) == "$old" ]]
  push=$outcome reject check apex
done
[[ $(GITHUB_EVENT_NAME=push push_status=error check keep) == "$old" ]]
[[ $(push_status=error check cloudfront) == "$old" ]]
[[ $(push_status=error check bootstrap) == "$old" ]]
GITHUB_EVENT_NAME=pull_request reject check keep
GITHUB_REF=refs/heads/other reject check apex
for mode in apex cloudfront bootstrap; do
  event "$mode"
  [[ $(bash deploy-mode.sh) == "$mode" ]]
  GITHUB_RUN_ATTEMPT=2 reject check "$mode"
  GITHUB_TRIGGERING_ACTOR=other reject check "$mode"
  GITHUB_ACTOR=other GITHUB_TRIGGERING_ACTOR=other reject check "$mode"
  GITHUB_ACTOR_ID=8 reject check "$mode"
  sender_type=Bot reject check "$mode"
  user_type=Bot reject check "$mode"
  user_login=other reject check "$mode"
  user_id=8 reject check "$mode"
  for role in write maintain read none error; do permission=$role reject check "$mode"; done
done
for invalid in '' deploy-keep deploy-APEX deploy-other deploy-cloudfront; do
  action=$invalid reject check apex
done
reject check keep
[[ $(target=$new check apex) == "$old" ]]
[[ $(target=$old check cloudfront) == "$old" ]]
[[ $(push=failure fail=tls api=503 check bootstrap) == "$old" ]]
head=stale reject check bootstrap
head=stale reject check cloudfront
GITHUB_EVENT_NAME=workflow_dispatch head=stale reject check keep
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
# 첫 설치가 중단된 서버는 정상 설정을 대조하기 전까지 다시 초기화하지 않는다.
(
  mkdir partial
  cp deploy.sh compose.yaml partial/
  cd partial
  fail=pull reject deploy first bootstrap 1
  [[ -f .env.new && ! -e .env ]]
  for mode in bootstrap keep apex cloudfront; do reject deploy first "$mode" 2; done
)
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
# 복귀보다 먼저 요청한 전환이 늦게 도착하면 이미지가 같아도 주소를 바꾸지 않는다.
reject deploy third apex 15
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
