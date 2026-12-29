# infra

AWS 인프라 Terraform. S3부터 PM과 PL이 기본 구성을 작성하고, 지원한 팀원이 함께 작성한다. 코드 오너는 [CODEOWNERS](../.github/CODEOWNERS)에 있다.

무엇을 만들지와 적용 방법은 배포 설계에서 정한다. 이 디렉터리에 Terraform을 쓰기 전에 읽는다. ([docs/spec/DEPLOYMENT.md](../docs/spec/DEPLOYMENT.md))

## 규칙

- AWS 변경은 **이 디렉터리의 PR로만** 한다. 콘솔에서 직접 바꾸지 않는다.
- GitHub Actions의 AWS 접근은 **OIDC**로만 한다. 액세스 키를 발급하지 않는다.
- IAM은 최소 권한. 예산 알림을 설정한다.
- `terraform.tfvars`, `*.tfstate`는 커밋하지 않는다 (`.gitignore`로 막혀 있다). 변수 예시는 `terraform.tfvars.example`에 값 없이 둔다.
- PR에서 CI가 `terraform fmt -check`와 `validate`를 돌리고, Checkov가 설정 취약점을 Code scanning에 보고한다.
- `infra/envs/prod`를 바꾸는 PR에는 `terraform-pr.yml`이 plan 요약을 댓글로 남긴다. `develop`에 머지되면 `terraform-apply.yml`이 적용한다. `infra/bootstrap`은 PM이 로컬에서 적용한다.

## plan 요약 읽는 법

공개 레포라 워크플로 로그와 PR 댓글을 누구나 본다. 그래서 **plan 전문을 찍지 않는다.** 대신 [`.github/scripts/plan-summary.jq`](../.github/scripts/plan-summary.jq)가 바뀌는 리소스 주소와 **속성 이름**까지만 낸다.

```
create 1, update 4

| 동작 | 리소스 | 바뀌는 속성 |
|---|---|---|
| create | `aws_cloudfront_response_headers_policy.security` | — |
| update | `aws_cloudfront_distribution.main` | 값 변경 `default_cache_behavior[0].response_headers_policy_id` |
| update | `aws_s3_bucket_policy.all["backups"]` | 값 미확정 `policy` |
```

속성 칸을 이렇게 읽는다.

| 표기 | 뜻 | 봐야 할 것 |
|---|---|---|
| **값 변경** | `before`와 `after`가 실제로 다르다 | 의도한 변경인지 본다 |
| **값 미확정** | apply 때 다시 계산해야 안다 (`after_unknown`) | 의도한 것이 아니면 왜 딸려 왔는지 본다 |
| **—** | `create`·`delete`·`read`라서 속성을 늘어놓지 않는다 | 리소스 자체가 맞는지 본다 |

`값 미확정`은 "바뀐다"가 아니라 **"지금은 모른다"**는 뜻이다. 다른 리소스를 고치면 그것을 참조하는 쪽까지 미확정으로 딸려 온다. 실제로 #260에서 CloudFront만 고쳤는데 S3 버킷 정책 세 개가 `값 미확정 policy`로 떴다.

딸려 온 것이 **버킷 정책이나 IAM 정책이면 적용 뒤에 직접 확인한다.** 잘못 바뀌면 버킷이 열린다.

```bash
aws s3api get-bucket-policy --bucket <버킷> --query Policy --output text | jq -S . > before.json
# apply 뒤
aws s3api get-bucket-policy --bucket <버킷> --query Policy --output text | jq -S . > after.json
diff before.json after.json
```

### 값을 늘리고 싶을 때

늘리지 않는다. 속성 **값**에는 승격 전 환경의 CloudFront 주소, 인스턴스 사설 IP, 보안 그룹·VPC·서브넷 ID가 들어 있다. 이 환경은 공개하지 않는 환경이고 `robots.txt`로 수집도 막고 있다. 아티팩트로 올리는 것도 같다 — 공개 레포는 아티팩트도 공개다. (비밀번호는 애초에 상태에 없다. [`secrets.tf`](envs/prod/secrets.tf) 첫 줄)

속성 **이름**은 경로라서 맵의 키가 섞여 들어온다 (`tags.Name` 같은 꼴). **맵의 키에 감추고 싶은 값을 쓰지 않는다.**

요약 jq를 고치면 [`.github/scripts/test-plan-summary.sh`](../.github/scripts/test-plan-summary.sh)가 CI에서 값 유출을 검사한다. plan 쪽은 PR 브랜치가 아니라 `develop`의 jq를 받아서 쓴다 — PR이 jq를 고쳐 값을 뽑아내지 못하게 한다.

## 구조

환경은 하나다. 스테이징을 따로 두지 않고 이 환경을 운영으로 승격한다. ([docs/spec/DEPLOYMENT.md](../docs/spec/DEPLOYMENT.md) 2절)

```
infra/
  bootstrap/      상태 버킷, GitHub OIDC 역할, 권한 경계. PM이 로컬에서 적용
  envs/
    prod/         홈페이지 리소스 전부
```

모듈은 두지 않는다. 같은 구성을 두 번 쓰는 곳이 생기면 그때 뺀다.

![운영 환경 구성](architecture.png)

그림을 고치면 `architecture.drawio`에서 PNG를 다시 뽑는다: `draw.io -x -f png -s 2 -o infra/architecture.png infra/architecture.drawio`
