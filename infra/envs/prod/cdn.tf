# 도메인을 사기 전이라 CloudFront 기본 주소를 쓴다. 사면 같은 배포에 붙인다. (DEPLOYMENT.md 1-3)
locals {
  frontend_origin = "https://${aws_cloudfront_distribution.main.domain_name}"
  # 앱의 비밀 헤더 필터가 이 이름을 본다. (DEPLOYMENT.md 3-3)
  origin_secret_header_name = "X-Origin-Verify"
}

resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "hackhu-hp-s3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_public_key" "gallery" {
  name        = "hackhu-hp-gallery"
  encoded_key = var.gallery_cdn_public_key
}

resource "aws_cloudfront_key_group" "gallery" {
  name  = "hackhu-hp-gallery"
  items = [aws_cloudfront_public_key.gallery.id]
}

# 삭제한 사진이 10분 뒤에는 열리지 않아야 해서 캐시를 10분으로 묶는다. (갤러리 5-1 4절)
resource "aws_cloudfront_cache_policy" "gallery" {
  name        = "hackhu-hp-gallery"
  min_ttl     = 0
  default_ttl = 600
  max_ttl     = 600

  parameters_in_cache_key_and_forwarded_to_origin {
    cookies_config {
      cookie_behavior = "none"
    }
    headers_config {
      header_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = "none"
    }
  }
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_origin_request_policy" "all_viewer" {
  name = "Managed-AllViewer"
}

data "aws_cloudfront_response_headers_policy" "security" {
  name = "Managed-SecurityHeadersPolicy"
}

# 확장자 없는 경로는 화면 주소라 index.html을 준다. 오류 응답 바꾸기는 배포 전체에 걸려 쓰지 않는다. (DEPLOYMENT.md 1-2)
resource "aws_cloudfront_function" "spa" {
  name    = "hackhu-hp-spa"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = <<-JS
    function handler(event) {
      var request = event.request;
      if (request.uri.split('/').pop().indexOf('.') === -1) {
        request.uri = '/index.html';
      }
      return request;
    }
  JS
}

resource "aws_cloudfront_distribution" "main" {
  enabled             = true
  comment             = "hackhu-hp"
  default_root_object = "index.html"
  price_class         = "PriceClass_200" # 한국 엣지가 들어가는 가장 싼 등급
  http_version        = "http2and3"

  origin {
    origin_id                = "frontend"
    domain_name              = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }

  origin {
    origin_id                = "uploads"
    domain_name              = aws_s3_bucket.uploads.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }

  # 인스턴스에 인증서가 없어 HTTP로 붙는다. 승격 전에 VPC origin으로 바꾼다. (DEPLOYMENT.md 3-3, 9-1)
  origin {
    origin_id   = "app"
    domain_name = aws_eip.app.public_dns

    custom_origin_config {
      http_port              = 8080
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }

    custom_header {
      name  = local.origin_secret_header_name
      value = var.origin_secret_header
    }
  }

  default_cache_behavior {
    target_origin_id           = "frontend"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa.arn
    }
  }

  # 로그인과 글쓰기에 GET 밖의 요청 방식이 필요하다. 쿠키와 헤더를 모두 넘기고 캐시하지 않는다. (DEPLOYMENT.md 1-1)
  ordered_cache_behavior {
    path_pattern               = "/api/*"
    target_origin_id           = "app"
    viewer_protocol_policy     = "https-only"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id   = data.aws_cloudfront_origin_request_policy.all_viewer.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id
  }

  # 앱이 만드는 객체 키가 gallery/{uuid} 형식이라 경로를 그대로 버킷 키로 넘긴다. 첨부(attachment/)는 열리지 않는다.
  ordered_cache_behavior {
    path_pattern               = "/gallery/*"
    target_origin_id           = "uploads"
    viewer_protocol_policy     = "https-only"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = false
    cache_policy_id            = aws_cloudfront_cache_policy.gallery.id
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id
    trusted_key_groups         = [aws_cloudfront_key_group.gallery.id]
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}
