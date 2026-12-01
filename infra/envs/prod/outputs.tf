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
