# Route 53은 us-east-1의 비대칭 서명 키만 지원한다.
resource "aws_kms_key" "dnssec" { # nosemgrep: terraform.aws.security.aws-kms-no-rotation.aws-kms-no-rotation — AWS는 비대칭 키 자동 교체를 지원하지 않아 infra/DNSSEC.md 절차로 교체한다.
  region                   = "us-east-1"
  description              = "Route 53 DNSSEC for khuhackhu.kr"
  customer_master_key_spec = "ECC_NIST_P256"
  key_usage                = "SIGN_VERIFY"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "EnableAccountIAMPolicies"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "AllowZoneSigning"
        Effect    = "Allow"
        Principal = { Service = "dnssec-route53.amazonaws.com" }
        Action    = ["kms:DescribeKey", "kms:GetPublicKey", "kms:Sign"]
        Resource  = "*"
        Condition = {
          StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id }
          ArnEquals    = { "aws:SourceArn" = aws_route53_zone.main.arn }
        }
      },
      {
        Sid       = "AllowRoute53ResourceGrant"
        Effect    = "Allow"
        Principal = { Service = "dnssec-route53.amazonaws.com" }
        Action    = "kms:CreateGrant"
        Resource  = "*"
        Condition = {
          Bool = { "kms:GrantIsForAWSResource" = true }
        }
      }
    ]
  })

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_route53_key_signing_key" "main" {
  hosted_zone_id             = aws_route53_zone.main.zone_id
  key_management_service_arn = aws_kms_key.dnssec.arn
  name                       = "khuhackhu_kr"

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_route53_hosted_zone_dnssec" "main" {
  hosted_zone_id = aws_route53_zone.main.zone_id
  depends_on     = [aws_route53_key_signing_key.main]

  # 상위 DS가 남은 상태에서 서명을 중단하면 도메인이 열리지 않는다.
  lifecycle {
    prevent_destroy = true
  }
}

output "dnssec_ds_record" {
  description = "위임과 서명을 검증한 뒤 등록기관에 전달할 공개 DS 레코드 (infra/DNSSEC.md)"
  value       = aws_route53_key_signing_key.main.ds_record
  depends_on  = [aws_route53_hosted_zone_dnssec.main]
}
