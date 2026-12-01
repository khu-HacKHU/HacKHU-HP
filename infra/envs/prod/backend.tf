# 상태 버킷은 infra/bootstrap이 만든다.
terraform {
  backend "s3" {
    bucket       = "khu-hackhu-hp-tfstate"
    key          = "prod/terraform.tfstate"
    region       = "ap-northeast-2"
    encrypt      = true
    use_lockfile = true
  }
}
