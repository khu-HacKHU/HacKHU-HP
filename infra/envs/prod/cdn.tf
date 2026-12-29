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

# 기본 함수를 덮어쓰면 연결 전파 중에 API와 사진 경로까지 index.html로 바뀔 수 있다.
resource "aws_cloudfront_function" "domain" {
  count   = local.attach_domain ? 1 : 0
  name    = "hackhu-hp-domain"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/domain.js")
}

resource "aws_cloudfront_distribution" "main" {
  aliases             = local.attach_domain ? local.domain_names : null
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
    response_headers_policy_id = data.aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = local.attach_domain ? aws_cloudfront_function.domain[0].arn : aws_cloudfront_function.spa.arn
    }
  }

  # 로그인과 글쓰기에 GET 밖의 요청 방식이 필요하다. 쿠키와 헤더를 모두 넘기고 캐시하지 않는다. (DEPLOYMENT.md 1-1)
  ordered_cache_behavior {
    dynamic "function_association" {
      for_each = aws_cloudfront_function.domain
      content {
        event_type   = "viewer-request"
        function_arn = function_association.value.arn
      }
    }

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
    dynamic "function_association" {
      for_each = aws_cloudfront_function.domain
      content {
        event_type   = "viewer-request"
        function_arn = function_association.value.arn
      }
    }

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
    cloudfront_default_certificate = !local.attach_domain
    acm_certificate_arn            = local.certificate_arn
    ssl_support_method             = local.attach_domain ? "sni-only" : null
    minimum_protocol_version       = local.attach_domain ? "TLSv1.2_2021" : null
  }
}
