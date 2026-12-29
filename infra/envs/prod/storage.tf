# 버킷 이름은 전역에서 고유해야 해서 계정 ID를 붙인다. 앞부분은 권한 경계가 허용하는 hackhu-hp- 접두사다.
locals {
  bucket_suffix = data.aws_caller_identity.current.account_id
}

data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "frontend" {
  bucket = "hackhu-hp-frontend-${local.bucket_suffix}"
}

# 사진과 자료게시판 첨부가 함께 들어간다. 앱이 버킷 하나(S3_BUCKET)만 받는다.
resource "aws_s3_bucket" "uploads" {
  bucket = "hackhu-hp-uploads-${local.bucket_suffix}"
}

# DB 덤프. 비밀번호 해시와 이메일이 들어 있다. (DEPLOYMENT.md 3-4)
resource "aws_s3_bucket" "backups" {
  bucket = "hackhu-hp-backups-${local.bucket_suffix}"
}

locals {
  buckets = {
    frontend = aws_s3_bucket.frontend
    uploads  = aws_s3_bucket.uploads
    backups  = aws_s3_bucket.backups
  }
}

resource "aws_s3_bucket_public_access_block" "all" {
  for_each                = local.buckets
  bucket                  = each.value.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "all" {
  for_each = local.buckets
  bucket   = each.value.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "all" {
  for_each = local.buckets
  bucket   = each.value.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  rule {
    id     = "abort-multipart"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "uploads" {
  bucket = aws_s3_bucket.uploads.id
  rule {
    id     = "abort-multipart"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# 오래된 덤프는 앱 역할이 아니라 수명 주기가 지운다. 앱 역할에는 지우기 권한이 없다. (DEPLOYMENT.md 3-4)
resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id
  rule {
    id     = "expire-dumps"
    status = "Enabled"
    filter {}
    expiration {
      days = 7
    }
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# 브라우저가 presigned PUT으로 버킷에 직접 올린다. 다른 출처라 CORS가 필요하다.
resource "aws_s3_bucket_cors_configuration" "uploads" {
  bucket = aws_s3_bucket.uploads.id
  cors_rule {
    allowed_methods = ["PUT"]
    # 앱이 전환을 마치기 전과 실패 후에도 기존 사진과 첨부 PUT이 가능해야 한다.
    allowed_origins = distinct([local.default_origin, local.frontend_origin])
    allowed_headers = ["*"]
    max_age_seconds = 3000
  }
}

data "aws_iam_policy_document" "bucket" {
  for_each = local.buckets

  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]
    resources = [
      each.value.arn,
      "${each.value.arn}/*",
    ]
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  # CloudFront OAC로만 읽는다. 업로드 버킷은 사진만 열고 첨부는 presigned GET으로만 받게 한다.
  dynamic "statement" {
    for_each = contains(["frontend", "uploads"], each.key) ? [1] : []
    content {
      sid       = "CloudFrontRead"
      actions   = ["s3:GetObject"]
      resources = [each.key == "uploads" ? "${each.value.arn}/gallery/*" : "${each.value.arn}/*"]
      principals {
        type        = "Service"
        identifiers = ["cloudfront.amazonaws.com"]
      }
      condition {
        test     = "StringEquals"
        variable = "AWS:SourceArn"
        values   = [aws_cloudfront_distribution.main.arn]
      }
    }
  }
}

resource "aws_s3_bucket_policy" "all" {
  for_each = local.buckets
  bucket   = each.value.id
  policy   = data.aws_iam_policy_document.bucket[each.key].json

  depends_on = [aws_s3_bucket_public_access_block.all]
}

# 태그가 커밋 SHA라 같은 태그를 덮어쓰지 못하게 한다. (DEPLOYMENT.md 1절)
resource "aws_ecr_repository" "backend" {
  name                 = "hackhu-hp-backend"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

# 되돌리기에 이전 이미지가 필요하다. (DEPLOYMENT.md 6절)
resource "aws_ecr_lifecycle_policy" "backend" {
  repository = aws_ecr_repository.backend.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep last 20 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 20
      }
      action = { type = "expire" }
    }]
  })
}

# 도커 awslogs 드라이버가 보낸다. 이름은 권한 경계가 허용하는 /hackhu-hp/ 아래다. (DEPLOYMENT.md 7절)
resource "aws_cloudwatch_log_group" "app" {
  name              = "/hackhu-hp/app"
  retention_in_days = 30
}

resource "aws_cloudwatch_log_group" "db" {
  name              = "/hackhu-hp/db"
  retention_in_days = 30
}
