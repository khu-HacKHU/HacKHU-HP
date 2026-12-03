# 메모리가 모자라면 이 값 하나로 올린다. (DEPLOYMENT.md 3-7)
variable "instance_type" {
  type    = string
  default = "t4g.small"
}

# 갤러리 서명 URL을 검증할 공개 키(PEM). 공개 키라 비밀이 아니다. 개인 키는 PM이 만들어 Secrets Manager에만 둔다.
variable "gallery_cdn_public_key" {
  type = string
}
