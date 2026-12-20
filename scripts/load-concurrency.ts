/**
 * Blanket Run - Concurrency Test
 * Tests the 20 vs 10 concurrency scenario as required by the PRD.
 *
 * This script creates 20 concurrent claim requests against a lot with 10 available units.
 * Expected result: exactly 10 successes, 10 insufficient stock failures.
 */

import { DynamoDBDocumentClient, GetCommand, PutCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { CONFIG, getDynamoDBClientConfig } from '../services/api/src/config';
import {
  generateClaimId,
  generateRequestHash,
  formatActiveResKey,
  formatEventId,
  calculateExpiry
} from '../services/api/src/tables';
import { randomUUID as uuidv4 } from 'crypto';

const client = new DynamoDBClient(getDynamoDBClientConfig());
const docClient = DynamoDBDocumentClient.from(client);

interface ConcurrencyTestResult {
  successes: number;
  insufficientStock: number;
  contention: number;
  otherErrors: number;
  errors: Array<{ volunteerId: string; error: string }>;
  finalLotState?: {
    availableQty: number;
    reservedQty: number;
    totalQty: number;
  };
  finalNeedState?: {
    remainingQty: number;
    reservedQty: number;
    requiredQty: number;
  };
}

async function runConcurrencyTest(options: {
  availableStock: number;
  claimQuantity: number;
  numVolunteers: number;
}): Promise<ConcurrencyTestResult> {
  const result: ConcurrencyTestResult = {
    successes: 0,
    insufficientStock: 0,
    contention: 0,
    otherErrors: 0,
    errors: [],
  };

  const now = new Date().toISOString();
  const lotId = `lot_concurrent_${Date.now()}`;
  const needId = `need_concurrent_${Date.now()}`;
  const lot = lotId.substring(0, 100);
  const need = needId.substring(0, 100);

  console.log(`\n=== Concurrency Test Setup ===`);
  console.log(`Available stock: ${options.availableStock}`);
  console.log(`Claim quantity: ${options.claimQuantity}`);
  console.log(`Number of volunteers: ${options.numVolunteers}`);

  // 1. Create test lot
  const organizerId = 'org_test_' + uuidv4().substring(0, 8);
  const cpId = 'cp_test';

  try {
    await docClient.send(new PutCommand({
      TableName: CONFIG.TABLES.INVENTORY_LOTS,
      Item: {
        lotId,
        cpId,
        itemType: 'BLANKET',
        size: 'ADULT',
        condition: 'GOOD',
        totalQty: options.availableStock,
        availableQty: options.availableStock,
        reservedQty: 0,
        inTransitQty: 0,
        deliveredQty: 0,
        writtenOffQty: 0,
        createdBy: organizerId,
        createdAt: now,
      },
    }));
    console.log(`Created test lot: ${lotId} with ${options.availableStock} units`);
  } catch (e) {
    console.error('Failed to create test lot:', e);
    throw e;
  }

  // 2. Create test need with sufficient capacity
  const shelterId = 'shelter_test';

  try {
    await docClient.send(new PutCommand({
      TableName: CONFIG.TABLES.SHELTER_NEEDS,
      Item: {
        needId,
        shelterId,
        itemType: 'BLANKET',
        size: 'ADULT',
        requiredQty: options.numVolunteers * options.claimQuantity,
        remainingQty: options.numVolunteers * options.claimQuantity,
        reservedQty: 0,
        inTransitQty: 0,
        deliveredQty: 0,
        priority: 1,
        status: 'OPEN',
        version: 1,
        createdAt: now,
        updatedAt: now,
        byShelter: shelterId,
        byShelterSK: `${now}#${needId}`,
      },
    }));
    console.log(`Created test need: ${needId} with ${options.numVolunteers * options.claimQuantity} units required`);
  } catch (e) {
    console.error('Failed to create test need:', e);
    throw e;
  }

  // 3. Run concurrent claims
  console.log(`\n=== Running ${options.numVolunteers} concurrent claims ===`);

  const volunteerIds = Array.from({ length: options.numVolunteers }, (_, i) =>
    `vol_test_${i + 1}_${uuidv4().substring(0, 6)}`
  );

  // Create user records
  for (const volunteerId of volunteerIds) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.USERS,
        Item: {
          userId: volunteerId,
          email: `${volunteerId}@test.com`,
          name: `Test Volunteer ${volunteerId}`,
          role: 'VOLUNTEER',
          createdAt: now,
        },
      }));
    } catch (e) {
      // User might already exist from previous run
    }
  }

  // Execute claims
  const claimPromises = volunteerIds.map(async (volunteerId) => {
    const idempotencyKey = uuidv4();
    const claimId = generateClaimId(volunteerId, idempotencyKey);
    const requestHash = generateRequestHash(lot, need, options.claimQuantity);
    const claimExpiry = calculateExpiry(new Date(Date.now() + 3 * 60 * 60 * 1000));

    try {
      // Attempt the claim transaction
      const transactions = [
        // Update lot
        {
          Update: {
            TableName: CONFIG.TABLES.INVENTORY_LOTS,
            Key: { lotId },
            UpdateExpression: 'SET #av = #av - :q, #rs = #rs + :q',
            ExpressionAttributeNames: { '#av': 'availableQty', '#rs': 'reservedQty' },
            ExpressionAttributeValues: { ':q': options.claimQuantity },
            ConditionExpression: 'attribute_exists(lotId) AND #av >= :q',
          },
        },
        // Update need
        {
          Update: {
            TableName: CONFIG.TABLES.SHELTER_NEEDS,
            Key: { needId: need },
            UpdateExpression: 'SET remainingQty = remainingQty - :q, reservedQty = reservedQty + :q',
            ExpressionAttributeValues: { ':q': options.claimQuantity },
            ConditionExpression: 'attribute_exists(needId) AND status = :open AND remainingQty >= :q',
            ExpressionAttributeNames: { ':open': 'OPEN' },
          },
        },
        // Create claim
        {
          Put: {
            TableName: CONFIG.TABLES.CLAIMS,
            Item: {
              claimId,
              lotId,
              cpId,
              needId: need,
              shelterId,
              volunteerId,
              qty: options.claimQuantity,
              status: 'RESERVED',
              expiresAt: claimExpiry.expiresAt,
              expiresAtMs: claimExpiry.expiresAtMs,
              requestHash,
              deliveredQty: 0,
              undeliveredQty: 0,
              transitionTimestamps: { reservedAt: now },
              byVolunteer: volunteerId,
              byVolunteerSK: `${now}#${claimId}`,
              byNeed: need,
              byNeedSK: `${now}#${claimId}`,
            },
            ConditionExpression: 'attribute_not_exists(claimId)',
          },
        },
        // Create active reservation
        {
          Put: {
            TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
            Item: {
              lotId,
              reapAfterClaim: formatActiveResKey(claimExpiry.reapAfterMs, claimId),
              reapAfterMs: claimExpiry.reapAfterMs,
              claimId,
              qty: options.claimQuantity,
              needId: need,
              expiresAt: claimExpiry.expiresAt,
            },
            ConditionExpression: 'attribute_not_exists(lotId) AND attribute_not_exists(reapAfterClaim)',
          },
        },
        // Create event
        {
          Put: {
            TableName: CONFIG.TABLES.INVENTORY_EVENTS,
            Item: {
              lotId,
              eventId: formatEventId('RESERVATION_CREATED', claimId),
              type: 'RESERVATION_CREATED',
              actorId: volunteerId,
              createdAt: now,
              availableChange: -options.claimQuantity,
              reservedChange: options.claimQuantity,
              claimId,
            },
            ConditionExpression: 'attribute_not_exists(eventId)',
          },
        },
      ];

      await docClient.send(new TransactWriteCommand({ TransactItems: transactions }));

      return { volunteerId, success: true, claimId };

    } catch (error: any) {
      if (error.code === 'ConditionalCheckFailedException' ||
          error.name === 'TransactionCanceledException') {
        return { volunteerId, success: false, error: 'INSUFFICIENT_STOCK' };
      }
      return { volunteerId, success: false, error: error.name || error.message };
    }
  });

  const results = await Promise.allSettled(claimPromises);

  // Process results
  for (const settled of results) {
    if (settled.status === 'fulfilled') {
      const r = settled.value;
      if (r.success) {
        result.successes++;
      } else if (r.error === 'INSUFFICIENT_STOCK') {
        result.insufficientStock++;
      } else {
        result.otherErrors++;
        result.errors.push({ volunteerId: r.volunteerId, error: r.error || 'Unknown error' });
      }
    } else {
      result.otherErrors++;
      result.errors.push({ volunteerId: 'unknown', error: 'Promise rejected' });
    }
  }

  // 4. Get final state
  const lotResponse = await docClient.send(new GetCommand({
    TableName: CONFIG.TABLES.INVENTORY_LOTS,
    Key: { lotId },
    ConsistentRead: true,
  }));

  const needResponse = await docClient.send(new GetCommand({
    TableName: CONFIG.TABLES.SHELTER_NEEDS,
    Key: { needId: need },
    ConsistentRead: true,
  }));

  if (lotResponse.Item) {
    result.finalLotState = {
      availableQty: lotResponse.Item.availableQty,
      reservedQty: lotResponse.Item.reservedQty,
      totalQty: lotResponse.Item.totalQty,
    };
  }

  if (needResponse.Item) {
    result.finalNeedState = {
      remainingQty: needResponse.Item.remainingQty,
      reservedQty: needResponse.Item.reservedQty,
      requiredQty: needResponse.Item.requiredQty,
    };
  }

  return result;
}

// Run the test
async function main() {
  console.log('Starting Blanket Run Concurrency Test...');
  console.log('Expected: 10 successes, 10 insufficient stock, availableQty=0, reservedQty=10');

  const testResult = await runConcurrencyTest({
    availableStock: 10,
    claimQuantity: 1,
    numVolunteers: 20,
  });

  console.log('\n=== Test Results ===');
  console.log(`Successful claims: ${testResult.successes}`);
  console.log(`Insufficient stock: ${testResult.insufficientStock}`);
  console.log(`Contentions (to be retried): ${testResult.contention}`);
  console.log(`Other errors: ${testResult.otherErrors}`);

  if (testResult.finalLotState) {
    console.log('\nFinal lot state:');
    console.log(`  Available: ${testResult.finalLotState.availableQty}`);
    console.log(`  Reserved: ${testResult.finalLotState.reservedQty}`);
    console.log(`  Total: ${testResult.finalLotState.totalQty}`);
  }

  if (testResult.finalNeedState) {
    console.log('\nFinal need state:');
    console.log(`  Remaining: ${testResult.finalNeedState.remainingQty}`);
    console.log(`  Reserved: ${testResult.finalNeedState.reservedQty}`);
    console.log(`  Required: ${testResult.finalNeedState.requiredQty}`);
  }

  // Verify invariants
  const lotState = testResult.finalLotState;
  const needState = testResult.finalNeedState;

  console.log('\n=== Invariant Checks ===');

  let passed = true;

  if (lotState) {
    const sum = lotState.availableQty + lotState.reservedQty;
    const invariantOk = sum === lotState.totalQty && lotState.availableQty >= 0 && lotState.reservedQty >= 0;
    console.log(`Lot invariant (${lotState.availableQty} + ${lotState.reservedQty} = ${sum} vs ${lotState.totalQty}): ${invariantOk ? 'PASS' : 'FAIL'}`);
    if (!invariantOk) passed = false;
  }

  if (needState && lotState) {
    const committed = needState.reservedQty;  // No inTransit or delivered in this test
    const calculatedRemaining = needState.requiredQty - committed;
    const needInvariantOk = needState.remainingQty === calculatedRemaining;
    console.log(`Need invariant (remaining ${needState.remainingQty} vs calculated ${calculatedRemaining}): ${needInvariantOk ? 'PASS' : 'FAIL'}`);
    if (!needInvariantOk) passed = false;
  }

  // Check test requirements
  console.log('\n=== Test Requirements ===');
  console.log(`${testResult.successes} successes (expected: 10): ${testResult.successes === 10 ? 'PASS' : 'FAIL'}`);
  console.log(`${testResult.insufficientStock} insufficient stock (expected: 10): ${testResult.insufficientStock === 10 ? 'PASS' : 'FAIL'}`);
  console.log(`Available qty = 0: ${testResult.finalLotState?.availableQty === 0 ? 'PASS' : 'FAIL'}`);
  console.log(`Reserved qty = 10: ${testResult.finalLotState?.reservedQty === 10 ? 'PASS' : 'FAIL'}`);
  console.log(`No negative counters: ${testResult.finalLotState && testResult.finalLotState.availableQty >= 0 && testResult.finalLotState.reservedQty >= 0 ? 'PASS' : 'FAIL'}`);

  const allPassed = passed
    && testResult.successes === 10
    && testResult.insufficientStock === 10
    && testResult.finalLotState?.availableQty === 0
    && testResult.finalLotState?.reservedQty === 10
    && testResult.otherErrors === 0;

  console.log(`\n=== OVERALL: ${allPassed ? 'PASS' : 'FAIL'} ===`);

  process.exit(allPassed ? 0 : 1);
}

main().catch(error => {
  console.error('Test failed:', error);
  process.exit(1);
});