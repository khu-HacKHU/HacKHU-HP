# 값은 넣지 않는다. Terraform이 값을 만들거나 받으면 상태에 남고, 상태는 plan 역할로 읽힌다.
# PM이 적용 뒤 CLI로 값을 넣는다. (DEPLOYMENT.md 4절)
locals {
  secrets = {
    DATABASE_PASSWORD       = "hackhu-hp/database-password"
    POSTGRES_PASSWORD       = "hackhu-hp/postgres-password"
    JWT_SECRET              = "hackhu-hp/jwt-secret"
    GALLERY_CDN_PRIVATE_KEY = "hackhu-hp/gallery-cdn-private-key"
    # 활성 관리자가 없을 때 서버가 시작하려면 세 값이 모두 필요하다. (application.yml app.initial-admin)
    # 이메일과 이름은 개인정보라 변수나 레포에 두지 않는다. (DEPLOYMENT.md 4절)
    INITIAL_ADMIN_EMAIL    = "hackhu-hp/initial-admin-email"
    INITIAL_ADMIN_NAME     = "hackhu-hp/initial-admin-name"
    INITIAL_ADMIN_PASSWORD = "hackhu-hp/initial-admin-password"
  }
}

resource "aws_secretsmanager_secret" "app" {
  for_each = local.secrets
  name     = each.value
}
