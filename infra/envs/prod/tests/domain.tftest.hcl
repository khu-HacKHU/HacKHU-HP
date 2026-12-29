mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "000000000000" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{}" }
  }
  mock_data "aws_acm_certificate" {
    defaults = { arn = "arn:aws:acm:us-east-1:123456789012:certificate/existing" }
  }
  mock_resource "aws_cloudfront_function" {
    override_during = plan
    defaults        = { arn = "arn:aws:cloudfront::123456789012:function/test" }
  }
  mock_resource "aws_cloudfront_key_group" {
    override_during = plan
    defaults        = { id = "gallery-group" }
  }
  mock_resource "aws_cloudfront_distribution" {
    override_during = plan
    defaults        = { status = "Deployed", domain_name = "test.cloudfront.net" }
  }
  mock_resource "aws_acm_certificate" {
    override_during = plan
    defaults = {
      arn = "arn:aws:acm:us-east-1:000000000000:certificate/mock"
      domain_validation_options = [
        for name in ["khuhackhu.kr", "www.khuhackhu.kr"] : {
          domain_name           = name
          resource_record_name  = "_test.${name}"
          resource_record_type  = "CNAME"
          resource_record_value = "test.example.invalid."
        }
      ]
    }
  }
}

override_resource {
  target          = aws_cloudfront_function.spa
  override_during = plan
  values          = { arn = "arn:aws:cloudfront::000000000000:function/spa" }
}

run "default_address" {
  command = plan
  variables { domain_mode = "cloudfront" }
  assert {
    condition = (
      length(aws_acm_certificate.site) == 0 && length(data.aws_acm_certificate.existing) == 0 &&
      length(aws_route53_record.validation) == 0 && length(aws_route53_record.site) == 0 &&
      aws_cloudfront_function.spa.publish && aws_cloudfront_function.spa.code == file("${path.module}/domain.js") &&
      one(aws_cloudfront_distribution.main.default_cache_behavior[0].function_association).function_arn == aws_cloudfront_function.spa.arn &&
      length(aws_cloudfront_function.domain) == 0 && aws_cloudfront_distribution.main.aliases == null &&
      alltrue([for b in aws_cloudfront_distribution.main.ordered_cache_behavior : length(b.function_association) == 0]) &&
      aws_cloudfront_distribution.main.viewer_certificate[0].cloudfront_default_certificate &&
      output.frontend_origin == "https://test.cloudfront.net" &&
      one(one(aws_s3_bucket_cors_configuration.uploads.cors_rule).allowed_origins) == output.frontend_origin
    )
    error_message = "기본 인증서, SPA 함수와 기존 업로드 출처를 유지하세요."
  }
}

# PR plan과 자동 apply가 쓰는 값 그대로 신규 발급을 검증한다.
run "issue" {
  command = plan
  assert {
    condition = (
      length(aws_acm_certificate.site) == 1 && one(aws_acm_certificate.site[0].options).export == "DISABLED" &&
      aws_acm_certificate.site[0].region == "us-east-1" && aws_acm_certificate.site[0].domain_name == "khuhackhu.kr" &&
      setunion(["khuhackhu.kr"], aws_acm_certificate.site[0].subject_alternative_names) == toset(["khuhackhu.kr", "www.khuhackhu.kr"]) &&
      aws_acm_certificate.site[0].validation_method == "DNS" && length(data.aws_acm_certificate.existing) == 0 &&
      aws_acm_certificate_validation.site[0].region == "us-east-1" &&
      aws_acm_certificate_validation.site[0].timeouts.create == "15m" &&
      toset(keys(aws_route53_record.validation)) == toset(["khuhackhu.kr", "www.khuhackhu.kr"]) &&
      alltrue([for r in aws_route53_record.validation : r.type == "CNAME" && !r.allow_overwrite]) &&
      aws_cloudfront_distribution.main.viewer_certificate[0].acm_certificate_arn == aws_acm_certificate_validation.site[0].certificate_arn
    )
    error_message = "두 이름만 DNS로 검증하고 내보내기를 끈 인증서 하나를 연결하세요."
  }
  assert {
    condition = (
      length(aws_route53_record.site) == 2 &&
      alltrue([for r in aws_route53_record.site :
        r.type == "A" && !r.allow_overwrite && one(r.alias).name == aws_cloudfront_distribution.main.domain_name &&
        contains(aws_cloudfront_distribution.main.aliases, r.name)
      ]) &&
      aws_cloudfront_distribution.main.aliases == toset(["khuhackhu.kr", "www.khuhackhu.kr"]) &&
      !aws_cloudfront_distribution.main.viewer_certificate[0].cloudfront_default_certificate &&
      aws_cloudfront_distribution.main.viewer_certificate[0].minimum_protocol_version == "TLSv1.2_2021" &&
      aws_cloudfront_distribution.main.viewer_certificate[0].ssl_support_method == "sni-only" &&
      aws_cloudfront_distribution.main.wait_for_deployment &&
      aws_cloudfront_function.domain[0].publish && aws_cloudfront_function.domain[0].code == aws_cloudfront_function.spa.code &&
      alltrue([for b in concat(aws_cloudfront_distribution.main.default_cache_behavior, aws_cloudfront_distribution.main.ordered_cache_behavior) :
        one(b.function_association).event_type == "viewer-request" &&
        one(b.function_association).function_arn == aws_cloudfront_function.domain[0].arn
      ]) &&
      aws_cloudfront_distribution.main.ordered_cache_behavior[0].path_pattern == "/api/*" &&
      contains(aws_cloudfront_distribution.main.ordered_cache_behavior[0].allowed_methods, "POST") &&
      aws_cloudfront_distribution.main.ordered_cache_behavior[1].path_pattern == "/gallery/*" &&
      one(aws_cloudfront_distribution.main.ordered_cache_behavior[1].trusted_key_groups) == aws_cloudfront_key_group.gallery.id
    )
    error_message = "기존 배포에서 두 별칭, TLS, API와 갤러리 서명 검증을 유지하세요."
  }
  assert {
    condition = (
      output.frontend_origin == "https://khuhackhu.kr" &&
      one(aws_s3_bucket_cors_configuration.uploads.cors_rule).allowed_origins == toset(["https://test.cloudfront.net", output.frontend_origin]) &&
      one(one(aws_s3_bucket_cors_configuration.uploads.cors_rule).allowed_methods) == "PUT"
    )
    error_message = "전환과 복귀 시 기존 주소와 apex만 PUT을 허용해야 합니다."
  }
}

run "reuse" {
  command = plan
  variables { domain_mode = "reuse" }
  assert {
    condition = (
      length(aws_acm_certificate.site) == 0 && length(aws_route53_record.validation) == 0 &&
      length(aws_acm_certificate_validation.site) == 0 && data.aws_acm_certificate.existing[0].region == "us-east-1" &&
      aws_cloudfront_distribution.main.viewer_certificate[0].acm_certificate_arn == data.aws_acm_certificate.existing[0].arn &&
      length(aws_route53_record.site) == 2 && output.frontend_origin == "https://khuhackhu.kr"
    )
    error_message = "기존 인증서를 사용할 때 검증 레코드나 인증서를 다시 만들지 마세요."
  }
}

run "wait_for_distribution" {
  command = plan
  variables { domain_mode = "reuse" }
  override_resource {
    target          = aws_cloudfront_distribution.main
    override_during = plan
    values          = { status = "InProgress" }
  }
  expect_failures = [aws_route53_record.site]
}

run "invalid_mode" {
  command = plan
  variables { domain_mode = "other" }
  expect_failures = [var.domain_mode]
}
