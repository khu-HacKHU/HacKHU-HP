output "vpc_id" {
  value = aws_vpc.main.id
}

output "public_subnet_id" {
  value = aws_subnet.public.id
}

# 앱의 TRUSTED_PROXY_CIDRS에 넣는다. (DEPLOYMENT.md 4절)
output "public_subnet_cidr" {
  value = aws_subnet.public.cidr_block
}

output "app_security_group_id" {
  value = aws_security_group.app.id
}

# 아래는 배포 스크립트(#42)가 앱 환경 변수와 배포 대상으로 쓴다. (DEPLOYMENT.md 4절)
output "instance_id" {
  value = aws_instance.app.id
}

output "ecr_repository_url" {
  value = aws_ecr_repository.backend.repository_url
}

output "frontend_bucket" {
  value = aws_s3_bucket.frontend.bucket
}

output "uploads_bucket" {
  description = "S3_BUCKET"
  value       = aws_s3_bucket.uploads.bucket
}

output "backups_bucket" {
  value = aws_s3_bucket.backups.bucket
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.main.id
}

output "frontend_origin" {
  description = "FRONTEND_ORIGIN, GALLERY_CDN_BASE_URL"
  value       = local.frontend_origin
}

output "gallery_cdn_key_pair_id" {
  description = "GALLERY_CDN_KEY_PAIR_ID"
  value       = aws_cloudfront_public_key.gallery.id
}

output "origin_secret_header_name" {
  value = local.origin_secret_header_name
}

output "log_groups" {
  value = {
    app = aws_cloudwatch_log_group.app.name
    db  = aws_cloudwatch_log_group.db.name
  }
}

output "secret_names" {
  value = local.secrets
}
