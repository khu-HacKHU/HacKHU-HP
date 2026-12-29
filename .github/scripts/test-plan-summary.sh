#!/usr/bin/env bash
# plan-summary.jq 가 속성 이름만 내는지, 값을 흘리지 않는지 검사한다.
#
# 표본은 실제 plan 출력 모양을 줄인 것이다. #260(CSP)에서 막혔던 경우가 1·2번이다.

set -euo pipefail

program="$(dirname "${BASH_SOURCE[0]}")/plan-summary.jq"
failures=0

run() { jq -r -f "$program"; }

# expect_has <이름> <표본> <들어 있어야 하는 문자열>...
expect_has() {
  local name=$1 fixture=$2
  shift 2
  local out
  out=$(printf '%s' "$fixture" | run)
  local want
  for want in "$@"; do
    if [[ "$out" != *"$want"* ]]; then
      echo "[$name] 요약에 \"$want\"가 없습니다." >&2
      echo "--- 실제 출력 ---" >&2
      echo "$out" >&2
      failures=$((failures + 1))
    fi
  done
}

# expect_lacks <이름> <표본> <들어 있으면 안 되는 문자열>...
expect_lacks() {
  local name=$1 fixture=$2
  shift 2
  local out
  out=$(printf '%s' "$fixture" | run)
  local bad
  for bad in "$@"; do
    if [[ "$out" == *"$bad"* ]]; then
      echo "[$name] 요약에 \"$bad\"가 새어 나왔습니다." >&2
      echo "--- 실제 출력 ---" >&2
      echo "$out" >&2
      failures=$((failures + 1))
    fi
  done
}

# --- 1. 값 미확정 (#260에서 S3 버킷 정책이 뜬 이유) ---------------------------
# CloudFront 를 고치면 그 ARN 을 참조하는 data 읽기가 apply 로 미뤄진다. 그래서
# 정책 본문이 after 에서 null 이 되고 after_unknown 이 true 가 된다.
unknown_only='{"resource_changes":[{"address":"aws_s3_bucket_policy.all[\"backups\"]","change":{"actions":["update"],"before":{"id":"hackhu-hp-backups","policy":"{\"Statement\":[{\"Sid\":\"DenyInsecureTransport\"}]}"},"after":{"id":"hackhu-hp-backups","policy":null},"after_unknown":{"policy":true}}}]}'

expect_has "값 미확정" "$unknown_only" \
  'update 1' \
  '값 미확정 `policy`' \
  'aws_s3_bucket_policy.all["backups"]'
# 미확정인 속성은 "값 변경"으로도 같이 세지 않는다.
expect_lacks "값 미확정 중복 계산" "$unknown_only" '값 변경'
# 정책 본문이 로그에 남으면 안 된다.
expect_lacks "정책 본문 유출" "$unknown_only" 'DenyInsecureTransport' 'Statement'

# --- 2. 값 변경 (#260이 실제로 의도한 변경) -----------------------------------
changed='{"resource_changes":[{"address":"aws_cloudfront_distribution.main","change":{"actions":["update"],"before":{"domain_name":"d1a2b3c4d5e6f7.cloudfront.net","default_cache_behavior":[{"response_headers_policy_id":"67f7725c-6f97-4210-82d7-5512b31e9d03"}]},"after":{"domain_name":"d1a2b3c4d5e6f7.cloudfront.net","default_cache_behavior":[{"response_headers_policy_id":"9e1c6d4a-0000-1111-2222-333344445555"}]},"after_unknown":{}}}]}'

expect_has "값 변경" "$changed" \
  '값 변경 `default_cache_behavior[0].response_headers_policy_id`'
# 안 바뀐 속성은 적지 않는다.
expect_lacks "안 바뀐 속성" "$changed" 'domain_name'
# 배포 주소와 정책 ID 값은 로그에 남으면 안 된다.
expect_lacks "구성 유출" "$changed" \
  'd1a2b3c4d5e6f7' 'cloudfront.net' '67f7725c' '9e1c6d4a'

# --- 3. 값 변경과 미확정이 한 리소스에 같이 있는 경우 -------------------------
both='{"resource_changes":[{"address":"aws_instance.app","change":{"actions":["update"],"before":{"instance_type":"t4g.small","private_dns":"ip-10-0-1-23.ap-northeast-2.compute.internal"},"after":{"instance_type":"t4g.medium","private_dns":null},"after_unknown":{"private_dns":true}}}]}'

expect_has "변경과 미확정 동시" "$both" '값 변경 `instance_type`' '값 미확정 `private_dns`'
expect_lacks "사설 DNS 유출" "$both" 'ip-10-0-1-23' 't4g.small' 't4g.medium'

# --- 4. create·delete·read 는 속성을 늘어놓지 않는다 ---------------------------
others='{"resource_changes":[{"address":"aws_kms_key.dnssec","change":{"actions":["create"],"before":null,"after":{"description":"hackhu-hp dnssec"},"after_unknown":{"arn":true,"key_id":true}}},{"address":"data.aws_iam_policy_document.bucket[\"uploads\"]","change":{"actions":["read"],"before":null,"after":null,"after_unknown":true}},{"address":"aws_s3_bucket.old","change":{"actions":["delete"],"before":{"bucket":"hackhu-hp-old"},"after":null,"after_unknown":{}}}]}'

expect_has "create·read·delete" "$others" 'create 1' 'read 1' 'delete 1' '| — |'
expect_lacks "create 속성 나열" "$others" 'arn' 'key_id' 'description' 'hackhu-hp-old'

# --- 5. replace 는 동작 하나로 묶는다 -----------------------------------------
replace='{"resource_changes":[{"address":"aws_instance.app","change":{"actions":["delete","create"],"before":{"ami":"ami-0aaa"},"after":{"ami":"ami-0bbb"},"after_unknown":{}}}]}'

expect_has "replace" "$replace" 'replace 1' '값 변경 `ami`'
expect_lacks "replace 동작 표기" "$replace" 'delete 1' 'create 1'

# --- 6. no-op 만 있거나 아무것도 없을 때 --------------------------------------
expect_has "변경 없음" '{"resource_changes":[{"address":"aws_s3_bucket.frontend","change":{"actions":["no-op"],"before":{},"after":{},"after_unknown":{}}}]}' '변경 없음'
expect_has "resource_changes 없음" '{}' '변경 없음'

# --- 7. 속성이 많으면 자른다 --------------------------------------------------
many=$(jq -nc '{resource_changes:[{address:"aws_x.y",change:{actions:["update"],
  before:([range(12)] | map({key:"attr\(.)",value:"before"}) | from_entries),
  after:([range(12)] | map({key:"attr\(.)",value:"after"}) | from_entries),
  after_unknown:{}}}]}')

expect_has "속성 자르기" "$many" '외 4개'
expect_lacks "자른 뒤 값 유출" "$many" 'before' 'after"'

if [ "$failures" -ne 0 ]; then
  echo "plan 요약 검사 실패: $failures건" >&2
  exit 1
fi
echo "plan 요약 검사 통과"
