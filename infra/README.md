# infra

AWS 인프라 Terraform. S3부터 PM과 PL이 기본 구성을 작성하고, 지원한 팀원이 함께 작성한다. 코드 오너는 [CODEOWNERS](../.github/CODEOWNERS)에 있다.

무엇을 만들지와 적용 방법은 배포 설계에서 정한다. 이 디렉터리에 Terraform을 쓰기 전에 읽는다. ([docs/spec/DEPLOYMENT.md](../docs/spec/DEPLOYMENT.md))

## 규칙

- AWS 변경은 **이 디렉터리의 PR로만** 한다. 콘솔에서 직접 바꾸지 않는다.
- GitHub Actions의 AWS 접근은 **OIDC**로만 한다. 액세스 키를 발급하지 않는다.
- IAM은 최소 권한. 예산 알림을 설정한다.
- `terraform.tfvars`, `*.tfstate`는 커밋하지 않는다 (`.gitignore`로 막혀 있다). 변수 예시는 `terraform.tfvars.example`에 값 없이 둔다.
- PR에서 CI가 `terraform fmt -check`와 `validate`를 돌리고, Checkov가 설정 취약점을 Code scanning에 보고한다.
- `infra/envs/prod`를 바꾸는 PR에는 `terraform-pr.yml`이 plan에서 바뀌는 리소스 주소와 개수를 댓글로 남긴다. `develop`에 머지되면 `terraform-apply.yml`이 적용한다. `infra/bootstrap`은 PM이 로컬에서 적용한다.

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
