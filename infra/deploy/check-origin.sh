#!/usr/bin/env bash
# 러너에서 실행한다. 이미지 준비 중 권한이 바뀌거나 다른 방식으로 전달되면 서버 반영을 막는다.
set -euo pipefail
mode=${1:?}
bucket=${2:?}
apex=https://khuhackhu.kr

expected=$(bash "$(dirname "$0")/deploy-mode.sh")
[[ $mode == "$expected" ]] || exit 1

# 수동 keep이 먼저 서버의 실행 번호를 올리면 대기 중인 push가 거부된다.
# 실패나 취소로 종료된 push 뒤에는 서비스 복구를 허용한다.
if [[ $GITHUB_EVENT_NAME == workflow_dispatch ]]; then
  gh run list --workflow deploy.yml --event push --branch develop --limit 1 --json headSha,status |
    jq -e --arg sha "$GITHUB_SHA" '.[0] | .headSha == $sha and .status == "completed"' >/dev/null
fi

distribution=$(aws cloudfront list-distributions --output json | jq -ec '
  [.DistributionList.Items[] | select(.Comment == "hackhu-hp")]
  | select(length == 1) | .[0] | select(.Enabled == true)')
domain=$(jq -er '.DomainName | select(test("^[a-z0-9]+[.]cloudfront[.]net$"))' <<<"$distribution")
default="https://$domain"

if [[ $mode == apex ]]; then
  # apply와 Deploy는 독립적으로 돈다. 다른 커밋의 성공이나 진행 중인 적용을 쓰지 않는다.
  succeeded() {
    gh run list --branch develop --limit 1 --json headSha,status,conclusion "$@" |
      jq -e --arg sha "$GITHUB_SHA" '.[0] | .headSha == $sha and .status == "completed" and .conclusion == "success"' >/dev/null
  }
  succeeded --workflow terraform-apply.yml
  succeeded --workflow deploy.yml --event push
  jq -e '
    .Status == "Deployed" and (.Aliases.Items | sort) == ["khuhackhu.kr", "www.khuhackhu.kr"] and
    (.ViewerCertificate | .SSLSupportMethod == "sni-only" and .MinimumProtocolVersion == "TLSv1.2_2021"
      and (.ACMCertificateArn | startswith("arn:aws:acm:us-east-1:")))' <<<"$distribution" >/dev/null
fi

if [[ $mode != keep ]]; then
  # 전환 중에는 두 출처의 PUT이 모두 필요하다. 복귀는 새 주소 장애 중에도 가능해야 한다.
  aws s3api get-bucket-cors --bucket "$bucket" --output json |
    jq -e --arg old "$default" --arg new "$apex" --arg mode "$mode" '
      .CORSRules | length == 1 and (.[0] | .AllowedMethods == ["PUT"] and .AllowedHeaders == ["*"] and
        ((.AllowedOrigins | sort) == ([$old, $new] | sort) or ($mode != "apex" and .AllowedOrigins == [$old])))' >/dev/null
fi

# 빈 서버는 이 배포에서 처음 API와 화면을 올린다. 운영 중인 서버에서만 주소를 바꾼다.
if [[ $mode == apex || $mode == cloudfront ]]; then
  probe() {
    local response
    response=$(curl -qsS --max-time 15 --tlsv1.2 --tls-max 1.2 --output /dev/null --write-out '%{http_code} %{redirect_url}' "$1")
    [[ $response == "$2" ]] || exit 1
  }
  target=$default
  if [[ $mode == apex ]]; then
    target=$apex
    probe https://www.khuhackhu.kr/ "301 $apex/"
    for host in "$default" "$apex" https://www.khuhackhu.kr; do
      robots=$(curl -qsS --max-time 15 --write-out '%{http_code} %{content_type}' "$host/robots.txt")
      [[ $robots == $'User-agent: *\nDisallow: /\n200 text/plain' ]] || exit 1
    done
  fi
  probe "$target/" "200 "
  probe "$target/api/v1/users/me" "401 "
fi

# 대기했거나 이전 커밋을 다시 실행한 경우 서버에 보내지 않는다.
latest=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/develop" --jq .object.sha)
[[ $latest == "$GITHUB_SHA" ]] || exit 1
printf '%s\n' "$default"
