# Rehearsal only: same setup, aimed at the stand-in on this Mac.
provider "aws" {
  region                      = var.region
  access_key                  = "test"
  secret_key                  = "test"
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  endpoints {
    sts = "http://localhost:4566"
    iam = "http://localhost:4566"
    dynamodb = "http://localhost:4566"
    cognitoidp = "http://localhost:4566"
    lambda = "http://localhost:4566"
    sns = "http://localhost:4566"
    cloudwatch = "http://localhost:4566"
    cloudwatchlogs = "http://localhost:4566"
    budgets = "http://localhost:4566"
  }
}

# Rehearsal only: the stand-in signs tokens under its own address.
resource "aws_lambda_function" "sync" {
  environment {
    variables = {
      TABLE     = aws_dynamodb_table.progress.name
      ISSUER    = "http://localhost.floci.io:4566/${aws_cognito_user_pool.people.id}"
      CLIENT_ID = aws_cognito_user_pool_client.app.id
    }
  }
}
