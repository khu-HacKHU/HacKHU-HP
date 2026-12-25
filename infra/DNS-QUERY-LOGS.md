# khuhackhu.kr DNS 질의 로그

공개 영역의 권한 네임서버에 도착한 질의를 미국 동부 버지니아 북부 리전의 CloudWatch Logs 그룹 `/aws/route53/khuhackhu.kr`에 30일간 보관한다. 앱과 DB 로그의 보존 기간을 따랐다. 리졸버가 캐시로 응답한 질의는 기록되지 않는다.

Route 53의 질의 로깅 기능 자체는 무료다. 일반 DNS 질의 요금 외에 CloudWatch 로그 수집량, 저장량과 분석 시 스캔한 양에 따라 비용이 발생한다. [AWS 질의 로그 안내](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/query-logs.html)와 [CloudWatch 요금표](https://aws.amazon.com/cloudwatch/pricing/)를 참고한다.

리소스 정책은 현재 계정의 이 영역에서 오는 Route 53 서비스에만 해당 로그 그룹의 스트림 생성과 로그 쓰기를 허용한다. 열람 권한은 추가하지 않는다. 질의 이름과 리졸버 IP 등이 포함되므로 실제 로그를 공개 이슈나 PR에 복사하지 않는다.

## 위임 전 확인

1. Terraform 적용 후 `infra/envs/prod`에서 `terraform output name_servers`로 네임서버 4개를 확인한다.
2. 아래 명령으로 각 서버에 직접 질의한다. `NOERROR`와 권한 응답 표시인 `aa`가 있는지 확인한다.

   ```sh
   for ns in $(terraform output -json name_servers | jq -r '.[]'); do
     dig @"$ns" khuhackhu.kr SOA +norecurse +noall +comments +answer
   done
   ```

3. 로그 열람 권한이 있는 담당자가 us-east-1의 해당 그룹에서 테스트 시각, 질의 이름, SOA, NOERROR가 일치하는 이벤트를 확인한다. 기록이 없으면 위임을 보류하고 로그 그룹 리전, 정책의 계정과 영역 ARN, 질의 로그 연결 상태를 확인한다.

## 기록 중단과 복구

문제가 있으면 Terraform PR에서 `aws_route53_query_log.main` 연결만 먼저 제거한다. 계획에서 영역과 로그 그룹이 유지되는지 확인한다. 기존 로그는 30일 보존 후 만료된다. 원인을 수정한 뒤 연결을 복구하고 같은 질의로 기록을 다시 확인한다.
