// The AWS side: connects core.mjs to DynamoDB. The AWS SDK ships with Lambda, so there is nothing to install.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { handle } from './core.mjs';
import { makeVerifier } from './token.mjs';

const { TABLE, ISSUER, CLIENT_ID } = process.env;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ maxAttempts: 5 }));
const userFrom = makeVerifier({
  issuer: ISSUER, clientId: CLIENT_ID,
  getKeys: async () => (await fetch(`${ISSUER}/.well-known/jwks.json`, { signal: AbortSignal.timeout(3000) })).json(),
});

const db = {
  async all(user) {
    const items = [];
    let from;
    do {
      const r = await ddb.send(new QueryCommand({
        TableName: TABLE, KeyConditionExpression: 'pk = :u', ExpressionAttributeValues: { ':u': user }, ExclusiveStartKey: from,
      }));
      for (const { k, c, s, d } of r.Items) items.push({ k, c, s, d });
      from = r.LastEvaluatedKey;
    } while (from);
    return items;
  },
  async putIfNewer(user, item) {
    try {
      await ddb.send(new PutCommand({
        TableName: TABLE, Item: { pk: user, ...item },
        ConditionExpression: 'attribute_not_exists(pk) OR c < :c', ExpressionAttributeValues: { ':c': item.c },
      }));
      return true;
    } catch (e) {
      if (e.name === 'ConditionalCheckFailedException') return false;
      throw e;
    }
  },
  async remove(user, keys) {
    for (let i = 0; i < keys.length; i += 25) {
      let batch = { [TABLE]: keys.slice(i, i + 25).map((k) => ({ DeleteRequest: { Key: { pk: user, k } } })) };
      for (let tries = 0; Object.keys(batch).length; tries++) {
        if (tries > 6) throw new Error('could not remove everything');
        if (tries) await new Promise((r) => setTimeout(r, 100 * 2 ** tries));
        batch = (await ddb.send(new BatchWriteCommand({ RequestItems: batch }))).UnprocessedItems || {};
      }
    }
  },
};

export async function handler(event) {
  let r;
  try {
    const body = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body;
    r = await handle({ method: event.requestContext?.http?.method, body, user: await userFrom(event.headers?.authorization), db });
  } catch (e) {
    console.error('sync failed:', e.name); // the kind of error only, never anyone's progress
    r = { status: 503, body: { error: 'Couldn’t save just now. Your progress is safe on this phone.' } };
  }
  return { statusCode: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(r.body) };
}
