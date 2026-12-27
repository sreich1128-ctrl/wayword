# Wayword's sign-in and synced progress on AWS, sized to stay inside the free allowances.
# NOT APPLIED YET (2026-12-23). See docs/ACCOUNTS.md.
#
#   phone -> function URL -> sync function -> DynamoDB      Cognito holds the accounts
#
# What keeps the bill at zero:
#   - the database has a fixed size: too much traffic is refused, not billed
#   - a flood of requests turns syncing off within minutes (alarm -> stop topic -> stop function)
#   - a budget emails at 1 cent and turns syncing off at $1 (AWS cost figures can lag by 12 hours or more)

terraform {
  required_version = ">= 1.11"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.75" }
    archive = { source = "hashicorp/archive", version = "~> 2.8" }
  }
}

provider "aws" {
  region = var.region
  default_tags { tags = { app = "wayword" } }
}

variable "region" {
  type        = string
  default     = "eu-north-1"
  description = "Must match the region AWS gave the account (Stockholm for an address in Israel). Changing it later would replace the database and the accounts."
}
variable "alert_email" {
  type        = string
  description = "Where cost and shut-off alerts go. Set it in terraform.tfvars, which git ignores."
  validation {
    condition     = can(regex("^[^@ ]+@[^@ ]+\\.[^@ ]+$", var.alert_email))
    error_message = "Put a real email address here."
  }
}
variable "app_origins" {
  type        = list(string)
  description = "The web addresses allowed to call the sync function."
  default     = ["https://wayword-sigma.vercel.app", "https://sreich1128-ctrl.github.io", "http://localhost:5180"]
}
variable "flood_limit" {
  type        = number
  default     = 1000
  description = "Requests in 5 minutes that count as a flood and switch syncing off. AWS gives 1 million free a month."
}

data "aws_caller_identity" "me" {}
locals { account = data.aws_caller_identity.me.account_id }

# ---- Database: one row per thing a person has changed ----

resource "aws_dynamodb_table" "progress" {
  name         = "wayword-progress"
  billing_mode = "PROVISIONED" # the free allowance covers this mode only: 25 read and 25 write units, 25 GB
  # Leave a little spare. Any other table in this account shares the same 25.
  read_capacity               = 20
  write_capacity              = 20
  hash_key                    = "pk" # the person
  range_key                   = "k"  # what changed: "P#es:hello", "F#es:hello", "S"
  deletion_protection_enabled = true

  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "k"
    type = "S"
  }
  lifecycle { prevent_destroy = true }
}

# ---- Accounts: email and password ----
# Emailed sign-in codes would need a paid sender (Amazon SES). The free sender allows 50 emails a day,
# used here for confirming an address and resetting a password.

resource "aws_cognito_user_pool" "people" {
  name                     = "wayword"
  user_pool_tier           = "LITE" # 10,000 people a month free
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  deletion_protection      = "ACTIVE"

  username_configuration { case_sensitive = false }
  email_configuration { email_sending_account = "COGNITO_DEFAULT" }
  password_policy {
    minimum_length    = 10
    require_lowercase = false
    require_numbers   = false
    require_symbols   = false
    require_uppercase = false
  }
  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }
  lifecycle { prevent_destroy = true }
}

resource "aws_cognito_user_pool_client" "app" {
  name                          = "wayword-web"
  user_pool_id                  = aws_cognito_user_pool.people.id
  generate_secret               = false # a web page can't keep a secret
  explicit_auth_flows           = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  prevent_user_existence_errors = "ENABLED" # don't reveal who has an account
  enable_token_revocation       = true
  access_token_validity         = 60
  id_token_validity             = 60
  refresh_token_validity        = 180
  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "days"
  }
}

# ---- Sync function ----

data "archive_file" "server" {
  type        = "zip"
  source_dir  = "${path.module}/../server"
  output_path = "${path.module}/.build/server.zip"
}

data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_cloudwatch_log_group" "sync" {
  name              = "/aws/lambda/wayword-sync"
  retention_in_days = 14
}

resource "aws_iam_role" "sync" {
  name               = "wayword-sync"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}
data "aws_iam_policy_document" "sync" {
  statement {
    actions   = ["dynamodb:Query", "dynamodb:PutItem", "dynamodb:BatchWriteItem"]
    resources = [aws_dynamodb_table.progress.arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.sync.arn}:*"]
  }
}
resource "aws_iam_role_policy" "sync" {
  name   = "wayword-sync"
  role   = aws_iam_role.sync.id
  policy = data.aws_iam_policy_document.sync.json
}

resource "aws_lambda_function" "sync" {
  function_name    = "wayword-sync"
  role             = aws_iam_role.sync.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.server.output_path
  source_code_hash = data.archive_file.server.output_base64sha256
  memory_size      = 256
  timeout          = 15
  # -1 = running. The stop function sets 0; `terraform apply` sets it back.
  reserved_concurrent_executions = -1

  environment {
    variables = {
      TABLE     = aws_dynamodb_table.progress.name
      ISSUER    = "https://cognito-idp.${var.region}.amazonaws.com/${aws_cognito_user_pool.people.id}"
      CLIENT_ID = aws_cognito_user_pool_client.app.id
    }
  }
  depends_on = [aws_cloudwatch_log_group.sync, aws_iam_role_policy.sync]
}

# Open to the internet by design: the function itself checks the sign-in on every request.
resource "aws_lambda_function_url" "sync" {
  function_name      = aws_lambda_function.sync.function_name
  authorization_type = "NONE"
  cors {
    allow_origins = var.app_origins
    allow_methods = ["POST", "DELETE"]
    allow_headers = ["authorization", "content-type"]
    max_age       = 86400
  }
}

# ---- Off switch ----

resource "aws_sns_topic" "stop" { name = "wayword-stop" }

data "aws_iam_policy_document" "stop_topic" {
  statement {
    actions   = ["SNS:Publish"]
    resources = [aws_sns_topic.stop.arn]
    principals {
      type        = "Service"
      identifiers = ["budgets.amazonaws.com", "cloudwatch.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account]
    }
  }
}
resource "aws_sns_topic_policy" "stop" {
  arn    = aws_sns_topic.stop.arn
  policy = data.aws_iam_policy_document.stop_topic.json
}

# AWS emails a confirmation link after the first apply. No alerts arrive here until it's clicked.
resource "aws_sns_topic_subscription" "stop_email" {
  topic_arn = aws_sns_topic.stop.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_log_group" "stop" {
  name              = "/aws/lambda/wayword-stop"
  retention_in_days = 14
}
resource "aws_iam_role" "stop" {
  name               = "wayword-stop"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}
data "aws_iam_policy_document" "stop" {
  statement {
    actions   = ["lambda:PutFunctionConcurrency"]
    resources = [aws_lambda_function.sync.arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.stop.arn}:*"]
  }
}
resource "aws_iam_role_policy" "stop" {
  name   = "wayword-stop"
  role   = aws_iam_role.stop.id
  policy = data.aws_iam_policy_document.stop.json
}
resource "aws_lambda_function" "stop" {
  function_name    = "wayword-stop"
  role             = aws_iam_role.stop.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "stop.handler"
  filename         = data.archive_file.server.output_path
  source_code_hash = data.archive_file.server.output_base64sha256
  timeout          = 15
  environment { variables = { TARGET = aws_lambda_function.sync.function_name } }
  depends_on = [aws_cloudwatch_log_group.stop, aws_iam_role_policy.stop]
}
resource "aws_lambda_permission" "stop" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.stop.function_name
  principal     = "sns.amazonaws.com"
  source_arn    = aws_sns_topic.stop.arn
}
resource "aws_sns_topic_subscription" "stop_function" {
  topic_arn  = aws_sns_topic.stop.arn
  protocol   = "lambda"
  endpoint   = aws_lambda_function.stop.arn
  depends_on = [aws_lambda_permission.stop]
}

resource "aws_cloudwatch_metric_alarm" "flood" {
  alarm_name          = "wayword-flood"
  alarm_description   = "Far more sync requests than normal. Syncing has been switched off; terraform apply turns it back on."
  namespace           = "AWS/Lambda"
  metric_name         = "Invocations"
  dimensions          = { FunctionName = aws_lambda_function.sync.function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  comparison_operator = "GreaterThanThreshold"
  threshold           = var.flood_limit
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.stop.arn]
}

# ---- Budget: the whole AWS account, not only Wayword ----

resource "aws_budgets_budget" "zero" {
  name         = "aws-should-be-free"
  budget_type  = "COST"
  time_unit    = "MONTHLY"
  limit_amount = "1"
  limit_unit   = "USD"
  # Count what things cost before sign-up credits hide it, so a leak shows while it's still free.
  cost_types {
    include_credit = false
    include_refund = false
  }

  notification {
    notification_type          = "ACTUAL"
    comparison_operator        = "GREATER_THAN"
    threshold_type             = "ABSOLUTE_VALUE"
    threshold                  = 0.01
    subscriber_email_addresses = [var.alert_email]
  }
  notification {
    notification_type          = "FORECASTED"
    comparison_operator        = "GREATER_THAN"
    threshold_type             = "PERCENTAGE"
    threshold                  = 100
    subscriber_email_addresses = [var.alert_email]
  }
  # $1 actually spent: email, and switch syncing off.
  notification {
    notification_type          = "ACTUAL"
    comparison_operator        = "GREATER_THAN"
    threshold_type             = "PERCENTAGE"
    threshold                  = 100
    subscriber_email_addresses = [var.alert_email]
    subscriber_sns_topic_arns  = [aws_sns_topic.stop.arn]
  }
  depends_on = [aws_sns_topic_policy.stop]
}

# Public values the app needs. None of these is a secret.
output "sync_url" { value = aws_lambda_function_url.sync.function_url }
output "client_id" { value = aws_cognito_user_pool_client.app.id }
output "region" { value = var.region }
