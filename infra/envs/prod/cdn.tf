# 도메인을 사기 전이라 CloudFront 기본 주소를 쓴다. 사면 같은 배포에 붙인다. (DEPLOYMENT.md 1-3)
locals {
  frontend_origin = "https://${aws_cloudfront_distribution.main.domain_name}"
}

# CloudFront에서 서버까지가 공중망을 지나지 않게 VPC 안으로 전달한다. 평문은 그대로다. (DEPLOYMENT.md 9-1, 9-2)
resource "aws_cloudfront_vpc_origin" "app" {
  vpc_origin_endpoint_config {
    name                   = "hackhu-hp-app"
    arn                    = aws_instance.app.arn
    http_port              = local.app_port
    https_port             = 443
    origin_protocol_policy = "http-only"

    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }
}

# VPC origin을 만들면 AWS가 이 그룹을 만든다. 그래서 VPC origin 뒤에 읽는다.
data "aws_security_group" "cloudfront_vpc_origin" {
  vpc_id = aws_vpc.main.id

  filter {
    name   = "group-name"
    values = ["CloudFront-VPCOrigins-Service-SG*"]
  }

  depends_on = [aws_cloudfront_vpc_origin.app]
}

resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "hackhu-hp-s3"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# 갤러리 서명 URL을 검증할 공개 키(PEM). 워크플로가 읽도록 레포에 둔다. 개인 키는 PM이 만들어 Secrets Manager에만 둔다.
resource "aws_cloudfront_public_key" "gallery" {
  name        = "hackhu-hp-gallery"
  encoded_key = file("${path.module}/gallery-cdn-public-key.pub")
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

# 빌드 결과물(frontend/dist)을 보고 정했다. 세 경로가 같은 배포에 묶여 있어 대부분 'self'다. (1-1)
#
#   script-src  index.html에 인라인 <script>가 없다. 번들 하나를 src로 부른다
#   style-src   CSS Modules가 외부 <link>로 나온다. 앱이 <style>을 그리지 않고 인라인 style 속성도
#               HTML에 남지 않는다. React의 style={{...}}는 CSSOM으로 넣어 CSP가 막지 않으므로
#               'unsafe-inline' 없이 시작한다. 정말 필요하면 Report-Only 보고에 찍힌다
#   img-src     Vite가 4KB 미만 SVG를 data URI로 인라인한다(assetsInlineLimit 기본값). 번들에 다섯 개
#               있고 <img src>로 쓰므로 data:가 있어야 한다
#   font-src    글꼴은 번들에 들어 있다. 외부 CDN을 거치지 않는다 (frontend/index.html)
#   connect-src 밖으로 나가는 것은 사진과 첨부의 presigned PUT 하나뿐이다. prod는 가상 호스트 방식이라
#               버킷 주소가 bucket_regional_domain_name과 같다 (StorageConfig.java)
locals {
  csp = join("; ", [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self' https://${aws_s3_bucket.uploads.bucket_regional_domain_name}",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
  ])
}

# Managed-SecurityHeadersPolicy는 CSP를 넣지 않아 커스텀 정책으로 바꾼다 (#247). 한 동작에 응답 헤더
# 정책은 하나뿐이라, 관리형 정책이 주던 다섯 헤더를 같은 값으로 그대로 옮기고 CSP만 더한다. 값은 AWS 문서의
# SecurityHeadersPolicy 설정표를 그대로 따랐다. X-Frame-Options는 DENY가 아니라 SAMEORIGIN이다.
# https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-response-headers-policies.html
resource "aws_cloudfront_response_headers_policy" "security" {
  name = "hackhu-hp-security-headers"

  security_headers_config {
    # override만 관리형 정책(false)과 다르게 true로 둔다. 앱은 HSTS를 보내지 않으므로(CloudFront와 EC2
    # 사이가 HTTP라 isSecure()가 false고, ForwardedHeaderFilter를 쓰지 않는다 — ClientIpResolver.java)
    # 지금 동작은 같고, 원본이 나중에 약한 값을 보내도 이 값이 이긴다. (Checkov CKV_AWS_259)
    #
    # include_subdomains와 preload는 넣지 않는다. 도메인을 붙일 때 정한다 (#170, #261).
    strict_transport_security {
      access_control_max_age_sec = 31536000
      override                   = true
    }

    content_type_options {
      override = true
    }

    frame_options {
      frame_option = "SAMEORIGIN"
      override     = false
    }

    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = false
    }

    xss_protection {
      protection = true
      mode_block = true
      override   = false
    }
  }

  # CloudFront에 Report-Only 전용 칸이 없어 커스텀 헤더로 낸다. 보고를 받을 주소를 두지 않으므로 위반은
  # 브라우저 콘솔에만 남는다. 강제 모드로 바꿀 때는 이 블록을 지우고 security_headers_config 안에
  # content_security_policy를 넣는다.
  custom_headers_config {
    items {
      header   = "Content-Security-Policy-Report-Only"
      value    = local.csp
      override = true
    }
  }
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

  # EC2 VPC origin은 인스턴스의 사설 DNS 이름을 원본 주소로 쓴다. 사설 IP는 멈췄다 켜도 바뀌지 않는다.
  origin {
    origin_id   = "app"
    domain_name = aws_instance.app.private_dns

    vpc_origin_config {
      vpc_origin_id = aws_cloudfront_vpc_origin.app.id
    }
  }

  default_cache_behavior {
    target_origin_id           = "frontend"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id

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
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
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
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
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
