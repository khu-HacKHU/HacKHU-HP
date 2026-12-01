# 값은 넣지 않는다. Terraform이 값을 만들거나 받으면 상태에 남고, 상태는 plan 역할로 읽힌다.
# PM이 적용 뒤 CLI로 값을 넣는다. (DEPLOYMENT.md 4절)
locals {
  secrets = {
    DATABASE_PASSWORD       = "hackhu-hp/database-password"
    POSTGRES_PASSWORD       = "hackhu-hp/postgres-password"
    JWT_SECRET              = "hackhu-hp/jwt-secret"
    GALLERY_CDN_PRIVATE_KEY = "hackhu-hp/gallery-cdn-private-key"
    ORIGIN_SECRET_HEADER    = "hackhu-hp/origin-secret-header"
    # 활성 관리자가 없을 때 서버가 시작하려면 필요하다. (application.yml app.initial-admin)
    INITIAL_ADMIN_PASSWORD = "hackhu-hp/initial-admin-password"
  }
}

resource "aws_secretsmanager_secret" "app" {
  for_each = local.secrets
  name     = each.value
}
