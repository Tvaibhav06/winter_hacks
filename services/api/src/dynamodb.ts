/**
 * Blanket Run - DynamoDB Client
 * Provides typed DynamoDB document client with proper configuration.
 */

import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, QueryCommand, ScanCommand, TransactWriteCommand, ConditionalExpressionAttributeValue } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { getDynamoDBClientConfig } from './config';

let documentClient: DynamoDBDocumentClient | null = null;

export function getDynamoDBClient(): DynamoDBDocumentClient {
  if (documentClient) {
    return documentClient;
  }

  const config = getDynamoDBClientConfig();
  const client = new DynamoDBClient(config);
  documentClient = DynamoDBDocumentClient.from(client, {
    marshallOptions: {
      removeUndefinedValues: true,
      convertClassToString: true,
      removeClassValues: true,
    },
    unmarshallOptions: {
      wrapNumbers: false,
    },
  });

  return documentClient;
}

// Helper for strongly consistent reads
export async function getStronglyConsistentItem<T>(
  client: DynamoDBDocumentClient,
  tableName: string,
  key: Record<string, string | number>
): Promise<T | null> {
  const command = new GetCommand({
    TableName: tableName,
    Key: key,
    ConsistentRead: true,
  });

  const response = await client.send(command);
  return response.Item as T | null;
}

// Helper for strongly consistent queries
export async function queryStronglyConsistent<T>(
  client: DynamoDBDocumentClient,
  tableName: string,
  keyConditionExpression: string,
  expressionAttributeValues: Record<string, unknown>,
  filterExpression?: string,
  filterExpressionAttributeValues?: Record<string, unknown>
): Promise<T[]> {
  const params: any = {
    TableName: tableName,
    KeyConditionExpression: keyConditionExpression,
    ExpressionAttributeValues: expressionAttributeValues,
    ConsistentRead: true,
  };

  if (filterExpression) {
    params.FilterExpression = filterExpression;
    if (filterExpressionAttributeValues) {
      params.ExpressionAttributeValues = {
        ...params.ExpressionAttributeValues,
        ...filterExpressionAttributeValues,
      };
    }
  }

  const command = new QueryCommand(params);
  const response = await client.send(command);
  return (response.Items as T[]) || [];
}

// Paginated scan helper
export async function scanPaginated<T>(
  client: DynamoDBDocumentClient,
  tableName: string,
  filterExpression?: string,
  expressionAttributeValues?: Record<string, unknown>,
  limit?: number,
  exclusiveStartKey?: Record<string, unknown>
): Promise<{ items: T[]; lastKey?: Record<string, unknown> }> {
  const params: any = {
    TableName: tableName,
  };

  if (filterExpression) {
    params.FilterExpression = filterExpression;
    if (expressionAttributeValues) {
      params.ExpressionAttributeValues = expressionAttributeValues;
    }
  }

  if (limit) {
    params.Limit = limit;
  }

  if (exclusiveStartKey) {
    params.ExclusiveStartKey = exclusiveStartKey;
  }

  const command = new ScanCommand(params);
  const response = await client.send(command);

  return {
    items: (response.Items as T[]) || [],
    lastKey: response.LastEvaluatedKey as Record<string, unknown> | undefined,
  };
}

// Transaction helper that returns detailed condition check failures
export interface TransactionErrorDetails {
  code: 'INSUFFICIENT_STOCK' | 'NEED_CAPACITY_EXCEEDED' | 'NEED_CLOSED' | 'IDEMPOTENCY_KEY_REUSED' | 'VERSION_CONFLICT' | 'INVALID_STATE_TRANSITION' | 'CONFLICT' | 'UNKNOWN';
  message: string;
  item?: string;
  attributes?: Record<string, unknown>;
}

export function parseTransactionError(error: any): TransactionErrorDetails {
  if (error.name === 'TransactionCanceledException' && error.cancellationReasons) {
    for (const reason of error.cancellationReasons) {
      if (reason.code === 4) {  // Conditional check failed
        // Try to extract the item and attributes
        if (reason.item) {
          return {
            code: 'CONFLICT',
            message: `Transaction condition failed for item: ${reason.item}`,
            item: reason.item,
            attributes: reason.attributes,
          };
        }
      }
    }
  }

  return {
    code: 'UNKNOWN',
    message: error.message || 'Unknown transaction error',
  };
}

// Export standard commands
export {
  PutCommand,
  UpdateCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  GetCommand,
}