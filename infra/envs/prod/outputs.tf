output "vpc_id" {
  value = aws_vpc.main.id
}

output "public_subnet_id" {
  value = aws_subnet.public.id
}

# 앱의 TRUSTED_PROXY_CIDRS. 앱이 보는 연결 상대 주소가 문서에 없어 대역을 좁히지 않는다.
# VPC origin일 때만 안전하다. 앱 포트에 닿는 것이 서비스 관리 보안 그룹을 통과한 우리 CloudFront뿐이라서다.
# 접두사 목록으로 돌아가면 남의 배포도 들어오므로 이 값을 다시 정한다. (DEPLOYMENT.md 4-2)
output "trusted_proxy_cidrs" {
  value = "0.0.0.0/0"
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
  description = "FRONTEND_ORIGIN, GALLERY_CDN_BASE_URL 전환 목표. 실행 중인 주소는 마지막 성공한 Deploy가 정한다."
  value       = local.frontend_origin
}

output "gallery_cdn_key_pair_id" {
  description = "GALLERY_CDN_KEY_PAIR_ID"
  value       = aws_cloudfront_public_key.gallery.id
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

output "name_servers" {
  description = "호스팅케이알에서 khuhackhu.kr에 지정할 Route 53 네임서버"
  value       = aws_route53_zone.main.name_servers
}
