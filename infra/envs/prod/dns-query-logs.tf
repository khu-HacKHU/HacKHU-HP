# 공개 영역의 질의 로그와 리소스 정책은 us-east-1에 둔다.
resource "aws_cloudwatch_log_group" "dns_queries" {
  region            = "us-east-1"
  name              = "/aws/route53/khuhackhu.kr"
  retention_in_days = 30
}

resource "aws_cloudwatch_log_resource_policy" "dns_queries" {
  region      = "us-east-1"
  policy_name = "hackhu-hp-route53-query-logs"

  policy_document = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "route53.amazonaws.com" }
      Action    = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource  = "${aws_cloudwatch_log_group.dns_queries.arn}:*"
      Condition = {
        ArnEquals    = { "aws:SourceArn" = aws_route53_zone.main.arn }
        StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id }
      }
    }]
  })
}

resource "aws_route53_query_log" "main" {
  zone_id                  = aws_route53_zone.main.zone_id
  cloudwatch_log_group_arn = aws_cloudwatch_log_group.dns_queries.arn

  depends_on = [aws_cloudwatch_log_resource_policy.dns_queries]
}
