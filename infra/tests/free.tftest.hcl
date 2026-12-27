# The rules that keep Wayword free, checked against a pretend AWS (no account needed).
# Run: terraform -chdir=infra test

mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
  mock_resource "aws_sns_topic" {
    defaults = { arn = "arn:aws:sns:eu-north-1:123456789012:wayword-stop" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/wayword" }
  }
  mock_resource "aws_lambda_function" {
    defaults = { arn = "arn:aws:lambda:eu-north-1:123456789012:function:wayword" }
  }
}

variables { alert_email = "alerts@example.com" }

run "stays_free" {
  command = apply # against the pretend AWS above

  assert {
    condition     = aws_dynamodb_table.progress.billing_mode == "PROVISIONED" && aws_dynamodb_table.progress.read_capacity <= 25 && aws_dynamodb_table.progress.write_capacity <= 25
    error_message = "The database must have a fixed size inside the free 25 units."
  }
  assert {
    condition     = aws_dynamodb_table.progress.deletion_protection_enabled && aws_cognito_user_pool.people.deletion_protection == "ACTIVE"
    error_message = "People's data and accounts must be protected from deletion."
  }
  assert {
    condition     = aws_cognito_user_pool.people.user_pool_tier == "LITE" && aws_cognito_user_pool.people.email_configuration[0].email_sending_account == "COGNITO_DEFAULT"
    error_message = "Accounts must use the free tier and the free email sender."
  }
  assert {
    condition     = aws_budgets_budget.zero.limit_amount == "1" && aws_budgets_budget.zero.cost_types[0].include_credit == false && length(aws_budgets_budget.zero.notification) == 3
    error_message = "The $1 budget and its three alerts must exist and must not be hidden by credits."
  }
  assert {
    condition     = length([for n in aws_budgets_budget.zero.notification : n if contains(coalesce(n.subscriber_sns_topic_arns, []), aws_sns_topic.stop.arn)]) == 1
    error_message = "Reaching the budget must trigger the off switch."
  }
  assert {
    condition     = contains(aws_cloudwatch_metric_alarm.flood.alarm_actions, aws_sns_topic.stop.arn) && aws_sns_topic_subscription.stop_function.endpoint == aws_lambda_function.stop.arn
    error_message = "A flood must trigger the off switch."
  }
}

run "refuses_a_missing_email" {
  command = plan
  variables { alert_email = "nobody" }
  expect_failures = [var.alert_email]
}
