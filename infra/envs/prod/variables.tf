# 메모리가 모자라면 이 값 하나로 올린다. (DEPLOYMENT.md 3-7)
variable "instance_type" {
  type    = string
  default = "t4g.small"
}
