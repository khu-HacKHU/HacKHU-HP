# terraform show -json tfplan 의 결과를 Markdown 요약으로 줄인다.
#
# 공개 레포라 워크플로 로그와 PR 댓글을 누구나 본다. 그래서 속성 "이름"만 내고
# 값은 내지 않는다. 비밀번호는 애초에 상태에 없지만(secrets.tf), 배포 주소나
# 사설 IP 같은 구성이 새면 안 된다. 자세한 근거는 infra/README.md에 있다.
#
# 쓰는 곳: terraform-plan.yml, terraform-apply.yml
# 검사: .github/scripts/test-plan-summary.sh

# ["a", 0, "b"] -> "a[0].b"
def pathstr:
  reduce .[] as $s ("";
    if ($s | type) == "number" then "\(.)[\($s)]"
    elif . == "" then "\($s)"
    else "\(.).\($s)"
    end);

# 중첩 구조를 잎까지 내려가 경로 하나로 펼친다. 값은 비교에만 쓰고 출력하지 않는다.
def leaves:
  if . == null then {}
  else
    [ paths(type != "object" and type != "array") as $p
      | { key: ($p | pathstr), value: (getpath($p) | tojson) } ]
    | from_entries
  end;

# after_unknown 에서 true 인 잎의 경로. apply 때 다시 계산해야 아는 속성이다.
def unknowns:
  if type != "object" and type != "array" then []
  else [ paths(. == true) | pathstr ]
  end;

# before 와 after 가 실제로 다른 속성. 미확정인 것은 빼서 겹쳐 세지 않는다.
def changed($before; $after; $unknown):
  ($before | leaves) as $b
  | ($after | leaves) as $a
  | [ (($b | keys) + ($a | keys) | unique)[]
      | select($b[.] != $a[.])
      | select([.] - $unknown | length > 0) ];

def cap($n):
  if length > $n then .[0:$n] + ["외 \(length - $n)개"] else . end;

def quoted: map("`\(.)`") | cap(8) | join(", ");

def cell($ch; $un):
  [ (if ($ch | length) > 0 then "값 변경 \($ch | quoted)" else empty end),
    (if ($un | length) > 0 then "값 미확정 \($un | quoted)" else empty end) ]
  | if length == 0 then "—" else join("<br>") end;

[ .resource_changes[]?
  | select(.change.actions != ["no-op"])
  | (if (.change.actions | length) > 1 then "replace" else .change.actions[0] end) as $action
  | (.change.after_unknown | unknowns) as $un
  # 속성은 update 와 replace 에만 붙인다. create·delete·read 는 리소스 전체가 대상이라
  # 속성을 늘어놓아도 알려 주는 것이 없다.
  | (if $action == "update" or $action == "replace"
     then changed(.change.before; .change.after; $un)
     else [] end) as $ch
  | { a: $action, r: .address, c: cell($ch; (if $action == "update" or $action == "replace" then $un else [] end)) }
] as $c
| if ($c | length) == 0 then "변경 없음"
  else ($c | group_by(.a) | map("\(.[0].a) \(length)") | join(", "))
       + "\n\n| 동작 | 리소스 | 바뀌는 속성 |\n|---|---|---|\n"
       + ($c | map("| \(.a) | `\(.r)` | \(.c) |") | join("\n"))
  end
