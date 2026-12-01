data "aws_ssm_parameter" "al2023_arm64" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_instance" "app" {
  ami                         = data.aws_ssm_parameter.al2023_arm64.value
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public.id
  vpc_security_group_ids      = [aws_security_group.app.id]
  iam_instance_profile        = aws_iam_instance_profile.app.name
  associate_public_ip_address = true # 탄력적 IP가 붙기 전 첫 부팅의 패키지 설치에 필요하다
  user_data                   = file("${path.module}/user_data.sh")
  monitoring                  = false
  ebs_optimized               = true

  # IMDSv1을 막아 SSRF로 역할 자격 증명이 나가지 않게 한다. (DEPLOYMENT.md 3절)
  # 앱 컨테이너가 인스턴스 역할을 쓰므로 도커 브리지를 한 단 더 지나는 홉 2가 필요하다.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  # 운영체제와 컨테이너 이미지만 둔다. DB 데이터는 아래 따로 둔 볼륨에 있다.
  root_block_device {
    volume_type           = "gp3"
    volume_size           = 10
    encrypted             = true
    delete_on_termination = true
  }

  tags = { Name = "hackhu-hp-app" }

  # 새 AMI가 나오거나 user_data를 고칠 때마다 서버가 다시 만들어지거나 멈추지 않게 한다. user_data는 첫 부팅에만 돈다.
  lifecycle {
    ignore_changes = [ami, user_data]
  }
}

# 인스턴스 종류를 바꿔 멈췄다 켜도 CloudFront 원본 주소가 바뀌지 않게 고정한다. (DEPLOYMENT.md 3-7)
resource "aws_eip" "app" {
  domain   = "vpc"
  instance = aws_instance.app.id

  tags = { Name = "hackhu-hp-app" }
}

# 인스턴스를 다시 만들어도 DB 데이터가 남게 루트와 따로 둔다. (DEPLOYMENT.md 3절)
resource "aws_ebs_volume" "db" {
  availability_zone = aws_subnet.public.availability_zone
  type              = "gp3"
  size              = 10
  encrypted         = true

  tags = { Name = "hackhu-hp-db" }

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_volume_attachment" "db" {
  device_name = "/dev/sdf"
  volume_id   = aws_ebs_volume.db.id
  instance_id = aws_instance.app.id
}

# 경로와 권한 경계는 apply 역할이 앱 역할을 만들 수 있는 조건이다. (infra/bootstrap/README.md)
resource "aws_iam_role" "app" {
  name                 = "hackhu-hp-app-server"
  path                 = "/hackhu-hp/app/"
  permissions_boundary = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:policy/hackhu-hp/hackhu-hp-app-boundary"
  assume_role_policy   = data.aws_iam_policy_document.app_assume.json
}

data "aws_iam_policy_document" "app_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_instance_profile" "app" {
  name = "hackhu-hp-app-server"
  path = "/hackhu-hp/app/"
  role = aws_iam_role.app.name
}

# SSM 접속과 명령 받기. ssm:SendCommand는 들어 있지 않다. (DEPLOYMENT.md 3-5)
resource "aws_iam_role_policy_attachment" "app_ssm" {
  role       = aws_iam_role.app.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "app" {
  statement {
    sid       = "Uploads"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.uploads.arn}/*"]
  }

  # 올리기만 한다. 앱이 뚫려도 백업을 읽거나 지우지 못한다. (DEPLOYMENT.md 3-4)
  statement {
    sid       = "BackupWriteOnly"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.backups.arn}/*"]
  }

  statement {
    sid       = "Secrets"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [for s in aws_secretsmanager_secret.app : s.arn]
  }

  statement {
    sid     = "Logs"
    actions = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = [
      "${aws_cloudwatch_log_group.app.arn}:*",
      "${aws_cloudwatch_log_group.db.arn}:*",
    ]
  }

  statement {
    sid       = "PullImages"
    actions   = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"]
    resources = [aws_ecr_repository.backend.arn]
  }

  # 리소스를 지정할 수 없는 액션이다.
  statement {
    sid       = "EcrLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "app" {
  name   = "app"
  role   = aws_iam_role.app.id
  policy = data.aws_iam_policy_document.app.json
}
