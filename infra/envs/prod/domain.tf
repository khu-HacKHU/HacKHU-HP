# 기존 영역과 배포를 유지하고 두 이름을 한 인증서로 발급한다. (infra/DOMAIN.md)
variable "domain_mode" {
  type     = string
  default  = "issue"
  nullable = false

  validation {
    condition     = contains(["cloudfront", "issue", "reuse"], var.domain_mode)
    error_message = "기본 주소(cloudfront), 신규 발급(issue), 기존 인증서(reuse) 중 하나를 선택하세요."
  }
}

locals {
  apex            = "khuhackhu.kr"
  domain_names    = toset([local.apex, "www.${local.apex}"])
  attach_domain   = var.domain_mode != "cloudfront"
  default_origin  = "https://${aws_cloudfront_distribution.main.domain_name}"
  frontend_origin = local.attach_domain ? "https://${local.apex}" : local.default_origin
  certificate_arn = one(concat(aws_acm_certificate_validation.site[*].certificate_arn, data.aws_acm_certificate.existing[*].arn))
}

# SAN, 검증 CNAME과 소유권을 사전 대조한 경우에만 사용한다. 후보가 없거나 여럿이면 멈춘다.
data "aws_acm_certificate" "existing" {
  count     = var.domain_mode == "reuse" ? 1 : 0
  region    = "us-east-1"
  domain    = local.apex
  statuses  = ["ISSUED"]
  types     = ["AMAZON_ISSUED"]
  key_types = ["RSA_2048", "EC_prime256v1"]
}

resource "aws_acm_certificate" "site" {
  count                     = var.domain_mode == "issue" ? 1 : 0
  region                    = "us-east-1"
  domain_name               = local.apex
  subject_alternative_names = ["www.${local.apex}"]
  validation_method         = "DNS"

  options {
    export = "DISABLED"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "validation" {
  for_each = var.domain_mode == "issue" ? {
    for option in aws_acm_certificate.site[0].domain_validation_options : option.domain_name => option
  } : {}

  zone_id         = aws_route53_zone.main.zone_id
  name            = each.value.resource_record_name
  type            = each.value.resource_record_type
  records         = [each.value.resource_record_value]
  ttl             = 300
  allow_overwrite = false
}

resource "aws_acm_certificate_validation" "site" {
  count                   = var.domain_mode == "issue" ? 1 : 0
  region                  = "us-east-1"
  certificate_arn         = aws_acm_certificate.site[0].arn
  validation_record_fqdns = [for record in aws_route53_record.validation : record.fqdn]

  # 역할 세션 60분 안에 배포와 상태 저장 시간을 남긴다. 지연되면 발급 상태를 확인하고 재개한다.
  timeouts {
    create = "15m"
  }
}

# 기존 배포는 IPv4 전용이다. CloudFront가 배포를 마친 뒤 두 A 별칭만 추가한다.
resource "aws_route53_record" "site" {
  for_each = local.attach_domain ? local.domain_names : toset([])

  zone_id         = aws_route53_zone.main.zone_id
  name            = each.key
  type            = "A"
  allow_overwrite = false

  lifecycle {
    # 중단 뒤 재실행에서 배포 자체에 변경이 없어도 전파가 끝나기 전에는 공개하지 않는다.
    precondition {
      condition     = aws_cloudfront_distribution.main.status == "Deployed"
      error_message = "두 별칭과 robots.txt 함수가 연결된 배포의 전파를 확인하고 다시 실행하세요."
    }
  }

  alias {
    name                   = aws_cloudfront_distribution.main.domain_name
    zone_id                = aws_cloudfront_distribution.main.hosted_zone_id
    evaluate_target_health = false
  }
}
