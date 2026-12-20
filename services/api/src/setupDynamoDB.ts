/**
 * Blanket Run - DynamoDB Table Setup
 * Creates the 8 required tables with proper schemas and indexes.
 */

import { DynamoDBClient, CreateTableCommand, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { CONFIG, getDynamoDBClientConfig } from './config';

const client = new DynamoDBClient(getDynamoDBClientConfig());

// Table definitions
const TABLE_DEFINITIONS = [
  {
    TableName: CONFIG.TABLES.USERS,
    KeySchema: [{ AttributeName: 'userId', KeyType: 'HASH' }],
    AttributeDefinitions: [{ AttributeName: 'userId', AttributeType: 'S' }],
    BillingMode: 'PAY_PER_REQUEST',
    StreamSpecification: { StreamEnabled: true, StreamViewType: 'NEW_AND_OLD_IMAGES' },
  },
  {
    TableName: CONFIG.TABLES.COLLECTION_POINTS,
    KeySchema: [{ AttributeName: 'cpId', KeyType: 'HASH' }],
    AttributeDefinitions: [{ AttributeName: 'cpId', AttributeType: 'S' }],
    BillingMode: 'PAY_PER_REQUEST',
  },
  {
    TableName: CONFIG.TABLES.SHELTERS,
    KeySchema: [{ AttributeName: 'shelterId', KeyType: 'HASH' }],
    AttributeDefinitions: [{ AttributeName: 'shelterId', AttributeType: 'S' }],
    BillingMode: 'PAY_PER_REQUEST',
  },
  {
    TableName: CONFIG.TABLES.INVENTORY_LOTS,
    KeySchema: [{ AttributeName: 'lotId', KeyType: 'HASH' }],
    AttributeDefinitions: [
      { AttributeName: 'lotId', AttributeType: 'S' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
    TimeToLiveSpecification: { Enabled: false },  // We manage expiry manually
  },
  {
    TableName: CONFIG.TABLES.SHELTER_NEEDS,
    KeySchema: [{ AttributeName: 'needId', KeyType: 'HASH' }],
    AttributeDefinitions: [
      { AttributeName: 'needId', AttributeType: 'S' },
      { AttributeName: 'byShelter', AttributeType: 'S' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
    GlobalSecondaryIndexes: [
      {
        IndexName: 'byShelter',
        KeySchema: [
          { AttributeName: 'byShelter', KeyType: 'HASH' },
          { AttributeName: 'byShelterSK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
    ],
  },
  {
    TableName: CONFIG.TABLES.CLAIMS,
    KeySchema: [{ AttributeName: 'claimId', KeyType: 'HASH' }],
    AttributeDefinitions: [
      { AttributeName: 'claimId', AttributeType: 'S' },
      { AttributeName: 'byVolunteer', AttributeType: 'S' },
      { AttributeName: 'byNeed', AttributeType: 'S' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
    GlobalSecondaryIndexes: [
      {
        IndexName: 'byVolunteer',
        KeySchema: [
          { AttributeName: 'byVolunteer', KeyType: 'HASH' },
          { AttributeName: 'byVolunteerSK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
      {
        IndexName: 'byNeed',
        KeySchema: [
          { AttributeName: 'byNeed', KeyType: 'HASH' },
          { AttributeName: 'byNeedSK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
    ],
  },
  {
    TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
    KeySchema: [
      { AttributeName: 'lotId', KeyType: 'HASH' },
      { AttributeName: 'reapAfterClaim', KeyType: 'RANGE' },
    ],
    AttributeDefinitions: [
      { AttributeName: 'lotId', AttributeType: 'S' },
      { AttributeName: 'reapAfterClaim', AttributeType: 'S' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
  },
  {
    TableName: CONFIG.TABLES.INVENTORY_EVENTS,
    KeySchema: [
      { AttributeName: 'lotId', KeyType: 'HASH' },
      { AttributeName: 'eventId', KeyType: 'RANGE' },
    ],
    AttributeDefinitions: [
      { AttributeName: 'lotId', AttributeType: 'S' },
      { AttributeName: 'eventId', AttributeType: 'S' },
    ],
    BillingMode: 'PAY_PER_REQUEST',
  },
];

export async function listExistingTables(): Promise<string[]> {
  const response = await client.send(new ListTablesCommand({}));
  return response.TableNames || [];
}

export async function createTable(tableDef: {
  TableName: string;
  KeySchema: { AttributeName: string; KeyType: 'HASH' | 'RANGE' }[];
  AttributeDefinitions: { AttributeName: string; AttributeType: 'S' | 'N' | 'B' }[];
  BillingMode: 'PAY_PER_REQUEST' | 'PROVISIONED';
  GlobalSecondaryIndexes?: any[];
  StreamSpecification?: any;
}): Promise<boolean> {
  try {
    await client.send(new CreateTableCommand(tableDef));
    console.log(`Created table: ${tableDef.TableName}`);
    return true;
  } catch (error: any) {
    if (error.name === 'ResourceInUseException') {
      console.log(`Table already exists: ${tableDef.TableName}`);
      return true;
    }
    console.error(`Failed to create table ${tableDef.TableName}:`, error);
    return false;
  }
}

export async function createAllTables(): Promise<{ created: string[]; failed: string[] }> {
  const result = {
    created: [] as string[],
    failed: [] as string[],
  };

  const existingTables = await listExistingTables();
  console.log('Existing tables:', existingTables);

  for (const tableDef of TABLE_DEFINITIONS) {
    if (existingTables.includes(tableDef.TableName)) {
      console.log(`Table already exists, skipping: ${tableDef.TableName}`);
      result.created.push(tableDef.TableName);
      continue;
    }

    const success = await createTable(tableDef as any);
    if (success) {
      result.created.push(tableDef.TableName);
    } else {
      result.failed.push(tableDef.TableName);
    }
  }

  return result;
}

// Run if called directly
if (require.main === module) {
  createAllTables()
    .then(result => {
      console.log('Setup complete:', result);
      process.exit(result.failed.length > 0 ? 1 : 0);
    })
    .catch(error => {
      console.error('Setup failed:', error);
      process.exit(1);
    });
}