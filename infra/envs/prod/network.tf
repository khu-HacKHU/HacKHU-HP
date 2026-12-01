# 퍼블릭 서브넷 하나에 인스턴스를 두고 인터넷 게이트웨이로 나간다. NAT Gateway와 프라이빗 서브넷은 두지 않는다. (DEPLOYMENT.md 3-1)
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  # SSM 에이전트가 서비스 엔드포인트 이름을 풀어야 한다.
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = { Name = "hackhu-hp" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "hackhu-hp" }
}

resource "aws_subnet" "public" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.0.0/24"
  availability_zone = "ap-northeast-2a"
  # 공인 IP는 인스턴스에서 명시적으로 준다. 이 서브넷에 무엇을 띄우든 저절로 공인 IP를 받지 않게 한다.
  map_public_ip_on_launch = false

  tags = { Name = "hackhu-hp-public" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = { Name = "hackhu-hp-public" }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# 보안 그룹을 지정하지 않은 리소스가 기본 그룹의 전부 허용 규칙을 받지 않게 비워 둔다.
resource "aws_default_security_group" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "hackhu-hp-default-locked" }
}

resource "aws_security_group" "app" {
  name        = "hackhu-hp-app"
  description = "App instance. Inbound only from CloudFront, no SSH"
  vpc_id      = aws_vpc.main.id

  tags = { Name = "hackhu-hp-app" }
}

# 우리 계정의 CloudFront VPC origin만 앱 포트에 닿게 한다. 접두사 목록과 달리 남의 배포는 통과하지 못해 비밀 헤더가 필요 없다.
# 22번은 열지 않고 SSM으로 접속한다. (DEPLOYMENT.md 3-3, 3-5, 9-2)
resource "aws_vpc_security_group_ingress_rule" "app_from_cloudfront" {
  security_group_id            = aws_security_group.app.id
  description                  = "App port from CloudFront VPC origin"
  ip_protocol                  = "tcp"
  from_port                    = local.app_port
  to_port                      = local.app_port
  referenced_security_group_id = data.aws_security_group.cloudfront_vpc_origin.id
}

# ECR, Secrets Manager, CloudWatch Logs, SSM 엔드포인트는 고정 대역이 없어 443만 연다.
# DNS(VPC 리졸버), IMDS, 시간 동기화는 보안 그룹이 거르지 않는다.
resource "aws_vpc_security_group_egress_rule" "app_https" {
  security_group_id = aws_security_group.app.id
  description       = "HTTPS to AWS service endpoints"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

locals {
  # 백엔드가 server.port를 정하지 않아 Spring Boot 기본값을 쓴다.
  app_port = 8080
}
