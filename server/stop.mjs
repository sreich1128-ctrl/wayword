// The off switch. Any alert on the "stop" topic (a traffic flood, or the budget reached) sets the sync
// function's allowance to zero. Wayword keeps working on every phone; only syncing pauses.
// To turn it back on: `terraform apply`.
import { LambdaClient, PutFunctionConcurrencyCommand } from '@aws-sdk/client-lambda';

export async function handler() {
  await new LambdaClient({}).send(new PutFunctionConcurrencyCommand({ FunctionName: process.env.TARGET, ReservedConcurrentExecutions: 0 }));
  console.log('sync stopped');
}
