# khuhackhu.kr DNSSEC 운영

[도메인 전환 절차](../docs/spec/DEPLOYMENT.md#1-3-도메인-구조)와 함께 진행한다. Terraform은 Route 53 서명까지 맡는다. 상위 `.kr` 영역의 DS 등록은 서명 검증 후 도메인 소유자가 등록기관에서 별도로 진행한다.

## 적용과 검증

1. PM은 Terraform 계획에서 기존 공개 영역이 교체되지 않고 미국 동부 버지니아 북부의 KMS 키, Route 53 키 서명 키(KSK), 영역 서명 설정만 추가되는지 확인한다. [KMS 키 1개는 월 1달러이며 요청 비용은 별도다.](https://aws.amazon.com/kms/pricing/)
2. 적용 후 PM은 운영 상태를 사용하는 `infra/envs/prod`에서 `terraform output name_servers`로 확인한 네임서버 4개에 각각 `dig @<네임서버> khuhackhu.kr DNSKEY +dnssec`와 `dig @<네임서버> khuhackhu.kr SOA +dnssec`를 실행한다. 네 곳 모두 DNSKEY와 SOA에 RRSIG가 있어야 한다. KSK가 ACTIVE이고 영역 서명이 SIGNING인지도 확인한다.
3. 기존 서비스 레코드 이관과 네임서버 위임을 마친 뒤 기존 NS와 서명 전 레코드의 최대 TTL이 모두 지나기를 기다린다. `dig +trace khuhackhu.kr NS`로 위임을 확인한다. 서명이나 위임이 불완전하면 DS를 등록하지 않는다.
4. PM은 `terraform output -raw dnssec_ds_record`를 활성 KSK의 DS와 대조한다. 운영진은 등록기관이 해당 도메인의 DS 등록을 지원하는지 확인하고 키 태그, 알고리즘, 다이제스트 유형, 다이제스트를 순서대로 등록한다. 지원 여부가 불확실하면 등록기관에 문의하고 전환 완료 처리를 보류한다.
5. 전파 후 `dig +dnssec khuhackhu.kr DS`의 값을 다시 대조하고 검증 리졸버에서 `dig +dnssec khuhackhu.kr SOA`가 NOERROR와 ad 플래그를 반환하는지 확인한다. 운영 중에는 CloudWatch의 DNSSECInternalFailure와 DNSSECKeySigningKeysNeedingAction 지표가 0보다 크면 즉시 조사한다.

## 되돌리기

DS를 등록한 뒤에는 서명을 유지한 채 운영진이 상위 DS의 TTL을 기록하고 DS부터 삭제한다. PM은 상위 권한 서버에서 삭제가 반영된 시점부터 기존 DS의 최대 TTL이 지날 때까지 기다린다. 그 전에 네임서버를 되돌리거나 KMS 키를 끄지 않는다. DS가 없고 기존 서비스가 정상인지 검증한 후 필요한 경우에만 별도 Terraform PR에서 삭제 보호를 검토하고 영역 서명, KSK, KMS 키 순으로 해제한다. 리소스 블록을 지우면 `prevent_destroy`도 함께 사라지므로 계획에서 삭제 대상을 다시 확인한다.

[AWS 서명 활성화 절차](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-configuring-dnssec-enable-signing.html)와 [서명 해제 절차](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-configuring-dnssec-disable.html)를 따른다.
