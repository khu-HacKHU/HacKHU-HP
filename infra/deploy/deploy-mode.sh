#!/usr/bin/env bash
# 일반 배포는 주소를 유지한다. 관리자 전용 요청은 새 실행에서만 처리한다. (infra/DOMAIN.md)
set -euo pipefail
[[ $GITHUB_REF == refs/heads/develop ]] || exit 1

case "$GITHUB_EVENT_NAME" in
  push|workflow_dispatch)
    jq -e '.action == null' "$GITHUB_EVENT_PATH" >/dev/null
    echo keep
    exit 0 ;;
  repository_dispatch) ;;
  *) exit 1 ;;
esac

# 재실행에는 최초 실행자의 권한이 쓰인다. 같은 관리자도 새 요청을 보내야 한다.
[[ $GITHUB_RUN_ATTEMPT == 1 && $GITHUB_TRIGGERING_ACTOR == "$GITHUB_ACTOR" ]] || exit 1
[[ -n $GITHUB_ACTOR && $GITHUB_ACTOR_ID =~ ^[1-9][0-9]*$ ]] || exit 1
mode=$(jq -er '
  select(.sender.type == "User" and .sender.login == env.GITHUB_ACTOR and
    (.sender.id | tostring) == env.GITHUB_ACTOR_ID)
  | {"deploy-apex":"apex", "deploy-cloudfront":"cloudfront", "deploy-bootstrap":"bootstrap"}[.action]
' "$GITHUB_EVENT_PATH")

# 이벤트 발신에 필요한 Contents 쓰기 권한만으로는 주소를 변경할 수 없다.
gh api "repos/$GITHUB_REPOSITORY/collaborators/$GITHUB_ACTOR/permission" |
  jq -e '.permission == "admin" and .user.type == "User" and .user.login == env.GITHUB_ACTOR and
    (.user.id | tostring) == env.GITHUB_ACTOR_ID' >/dev/null
printf '%s\n' "$mode"
