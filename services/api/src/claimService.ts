/**
 * Blanket Run - Claim Service (Core Reservation Engine)
 * Implements the five-item DynamoDB transaction for claims.
 */

import {
  TransactWriteCommand,
  TransactWriteCommandInput,
  GetCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { getDynamoDBClient } from './dynamodb';
import { CONFIG, generateRequestId } from './config';
import {
  generateClaimId,
  generateRequestHash,
  formatActiveResKey,
  formatEventId,
  calculateExpiry,
} from './tables';
import { ClaimRecord, InventoryLot, ShelterNeed, ActiveReservation, ClaimStatus } from './models';
import {
  insufficientStockError,
  needCapacityError,
  needClosedError,
  notFoundError,
  idempotencyKeyReusedError,
  contentionRetryLaterError,
} from './errors';
import { AuthContext } from '@blanket-run/shared';

type TransactWriteItem = NonNullable<TransactWriteCommandInput['TransactItems']>[number];

export interface ClaimTransactionResult {
  claimId: string;
  status: ClaimStatus;
  lotId: string;
  needId: string;
  quantity: number;
  expiresAt: string;
  expiresAtMs: number;
  reapAfterMs: number;
  isReplay?: boolean;
}

export interface ClaimInput {
  userId: string;
  idempotencyKey: string;
  lotId: string;
  needId: string;
  quantity: number;
}

// Pre-expiry check: find and expire overdue reservations
async function expireOverdueReservations(
  client: ReturnType<typeof getDynamoDBClient>,
  lotId: string,
  now: number
): Promise<void> {
  // Query active reservations for this lot with reapAfterMs <= now
  const queryParams = {
    TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
    KeyConditionExpression: 'lotId = :lotId',
    ExpressionAttributeValues: { ':lotId': lotId },
    ConsistentRead: true,
  };

  const response = await client.send(new QueryCommand(queryParams));
  const reservations = response.Items as ActiveReservation[] || [];

  const expiredReservations = reservations.filter(r => r.reapAfterMs <= now);

  // For each expired reservation, we need to:
  // 1. Update the claim status to EXPIRED
  // 2. Restore lot quantities
  // 3. Restore need quantities
  // 4. Delete the ActiveReservation
  // 5. Add an event

  // Note: In production, this would be done in a transaction.
  // For simplicity in MVP, we'll process them one by one
  for (const reservation of expiredReservations) {
    try {
      await processReservationExpiry(client, reservation, now);
    } catch (e) {
      console.error(`Error expiring reservation ${reservation.claimId}:`, e);
      // Continue processing others
    }
  }
}

async function processReservationExpiry(
  client: ReturnType<typeof getDynamoDBClient>,
  reservation: ActiveReservation,
  now: number
): Promise<void> {
  const claimId = reservation.claimId;

  // Get the claim to verify status
  const claimResponse = await client.send(new GetCommand({
    TableName: CONFIG.TABLES.CLAIMS,
    Key: { claimId },
    ConsistentRead: true,
  }));

  const claim = claimResponse.Item as ClaimRecord;
  if (!claim) return;

  // Only expire if still RESERVED
  if (claim.status !== 'RESERVED') return;

  // Transaction to expire
  const expiredAtIso = new Date().toISOString();
  const transactions: TransactWriteItem[] = [
    // Update claim status to EXPIRED
    {
      Update: {
        TableName: CONFIG.TABLES.CLAIMS,
        Key: { claimId },
        UpdateExpression: 'SET #status = :status, expiredAt = :expiredAt',
        ExpressionAttributeNames: { '#status': 'status' },
        ConditionExpression: 'attribute_exists(claimId) AND #status = :reserved',
        ExpressionAttributeValues: {
          ':status': 'EXPIRED',
          ':reserved': 'RESERVED',
          ':expiredAt': expiredAtIso,
        },
      },
    },
    // Restore lot quantities
    {
      Update: {
        TableName: CONFIG.TABLES.INVENTORY_LOTS,
        Key: { lotId: claim.lotId },
        UpdateExpression: 'SET availableQty = availableQty + :qty, reservedQty = reservedQty - :qty',
        ExpressionAttributeValues: { ':qty': claim.qty },
        ConditionExpression: 'attribute_exists(lotId)',
      },
    },
    // Restore need quantities
    {
      Update: {
        TableName: CONFIG.TABLES.SHELTER_NEEDS,
        Key: { needId: claim.needId },
        UpdateExpression: 'SET remainingQty = remainingQty + :qty, reservedQty = reservedQty - :qty',
        ConditionExpression: 'attribute_exists(needId) AND #status = :open',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':qty': claim.qty,
          ':open': 'OPEN',
        },
      },
    },
    // Delete active reservation
    {
      Delete: {
        TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
        Key: {
          lotId: reservation.lotId,
          reapAfterClaim: reservation.reapAfterClaim,
        },
      },
    },
    // Add expiry event
    {
      Put: {
        TableName: CONFIG.TABLES.INVENTORY_EVENTS,
        Item: {
          lotId: claim.lotId,
          eventId: formatEventId('EXPIRY', claim.claimId),
          type: 'EXPIRY',
          actorId: 'SYSTEM',
          createdAt: new Date().toISOString(),
          reason: 'Hold expired',
          availableChange: claim.qty,
          reservedChange: -claim.qty,
          claimId: claim.claimId,
        },
        ConditionExpression: 'attribute_not_exists(eventId)',
      },
    },
  ];

  await client.send(new TransactWriteCommand({
    TransactItems: transactions,
  }));
}

// Main claim transaction
export async function createClaim(
  auth: AuthContext,
  input: ClaimInput,
  maxRetries: number = CONFIG.MAX_RETRY_ATTEMPTS
): Promise<ClaimTransactionResult> {
  const client = getDynamoDBClient();
  const now = Date.now();
  const requestId = generateRequestId();

  let attempt = 0;
  let lastError: Error | null = null;

  while (attempt < maxRetries) {
    try {
      return await attemptClaimTransaction(client, auth, input, now, requestId);
    } catch (error: any) {
      attempt++;
      lastError = error;

      // Check for contention that should be retried
      if (isRetryableError(error, attempt, maxRetries)) {
        if (attempt < maxRetries) {
          const delay = calculateJitteredDelay(attempt);
          await sleep(delay);
          continue;
        }
        throw contentionRetryLaterError(`Retry budget exhausted after ${attempt} attempts`);
      }

      // Non-retryable error, re-throw
      throw error;
    }
  }

  throw lastError || new Error('Unknown error in claim creation');
}

async function attemptClaimTransaction(
  client: ReturnType<typeof getDynamoDBClient>,
  auth: AuthContext,
  input: ClaimInput,
  now: number,
  requestId: string
): Promise<ClaimTransactionResult> {
  // 1. Generate claimId and requestHash
  const claimId = generateClaimId(auth.sub, input.idempotencyKey);
  const requestHash = generateRequestHash(input.lotId, input.needId, input.quantity);

  // 2. Check for existing claim (idempotency check)
  const existingClaimResponse = await client.send(new GetCommand({
    TableName: CONFIG.TABLES.CLAIMS,
    Key: { claimId },
    ConsistentRead: true,
  }));

  const existingClaim = existingClaimResponse.Item as ClaimRecord | undefined;

  if (existingClaim) {
    if (existingClaim.requestHash === requestHash) {
      // Replay success
      return {
        claimId: existingClaim.claimId,
        status: existingClaim.status,
        lotId: existingClaim.lotId,
        needId: existingClaim.needId,
        quantity: existingClaim.qty,
        expiresAt: existingClaim.expiresAt,
        expiresAtMs: existingClaim.expiresAtMs,
        reapAfterMs: existingClaim.expiresAtMs + CONFIG.CLAIM_GRACE_PERIOD_MS,
        isReplay: true,
      };
    } else {
      throw idempotencyKeyReusedError('Idempotency key used with different payload');
    }
  }

  // 3. Expire any overdue reservations for this lot before reading lot & need
  await expireOverdueReservations(client, input.lotId, now);

  // 4. Load lot and need
  const [lotResponse, needResponse] = await Promise.all([
    client.send(new GetCommand({
      TableName: CONFIG.TABLES.INVENTORY_LOTS,
      Key: { lotId: input.lotId },
      ConsistentRead: true,
    })),
    client.send(new GetCommand({
      TableName: CONFIG.TABLES.SHELTER_NEEDS,
      Key: { needId: input.needId },
      ConsistentRead: true,
    })),
  ]);

  const lot = lotResponse.Item as InventoryLot | undefined;
  const need = needResponse.Item as ShelterNeed | undefined;

  if (!lot) {
    throw notFoundError(`Lot ${input.lotId}`);
  }
  if (!need) {
    throw notFoundError(`Need ${input.needId}`);
  }

  // 5. Validate lot and need
  if (lot.availableQty < input.quantity) {
    throw insufficientStockError(lot.lotId, lot.availableQty, input.quantity);
  }

  if (need.status !== 'OPEN') {
    throw needClosedError(need.needId);
  }

  if (need.remainingQty < input.quantity) {
    throw needCapacityError(need.needId, need.remainingQty, input.quantity);
  }

  // 6. Calculate expiry time
  const expiresAt = new Date(Date.now() + CONFIG.CLAIM_HOLD_DURATION_MS);
  const expiryInfo = calculateExpiry(expiresAt);

  // 7. Build the five-item transaction
  const transactions: TransactWriteItem[] = [
    // 1. Update lot: availableQty -= q, reservedQty += q
    {
      Update: {
        TableName: CONFIG.TABLES.INVENTORY_LOTS,
        Key: { lotId: lot.lotId },
        UpdateExpression: 'SET #av = #av - :q, #rs = #rs + :q',
        ExpressionAttributeNames: {
          '#av': 'availableQty',
          '#rs': 'reservedQty',
        },
        ExpressionAttributeValues: {
          ':q': input.quantity,
        },
        ConditionExpression: 'attribute_exists(lotId) AND #av >= :q',
      },
    },
    // 2. Update need: remainingQty -= q, reservedQty += q
    {
      Update: {
        TableName: CONFIG.TABLES.SHELTER_NEEDS,
        Key: { needId: need.needId },
        UpdateExpression: 'SET remainingQty = remainingQty - :q, reservedQty = reservedQty + :q',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':q': input.quantity,
          ':open': 'OPEN',
        },
        ConditionExpression: 'attribute_exists(needId) AND #status = :open AND remainingQty >= :q',
      },
    },
    // 3. Create claim
    {
      Put: {
        TableName: CONFIG.TABLES.CLAIMS,
        Item: {
          claimId,
          lotId: lot.lotId,
          cpId: lot.cpId,
          needId: need.needId,
          shelterId: need.shelterId,
          volunteerId: auth.sub,
          qty: input.quantity,
          status: 'RESERVED',
          expiresAt: expiryInfo.expiresAt,
          expiresAtMs: expiryInfo.expiresAtMs,
          requestHash,
          deliveredQty: 0,
          undeliveredQty: 0,
          transitionTimestamps: {
            reservedAt: new Date().toISOString(),
          },
          // GSI keys matching DynamoDB table definitions
          byVolunteer: auth.sub,
          byVolunteerSK: `${new Date().toISOString()}#${claimId}`,
          byNeed: need.needId,
          byNeedSK: `${new Date().toISOString()}#${claimId}`,
        },
        ConditionExpression: 'attribute_not_exists(claimId)',
      },
    },
    // 4. Create active reservation
    {
      Put: {
        TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
        Item: {
          lotId: lot.lotId,
          reapAfterClaim: formatActiveResKey(expiryInfo.reapAfterMs, claimId),
          reapAfterMs: expiryInfo.reapAfterMs,
          claimId,
          qty: input.quantity,
          needId: need.needId,
          expiresAt: expiryInfo.expiresAt,
        },
        ConditionExpression: 'attribute_not_exists(lotId) AND attribute_not_exists(reapAfterClaim)',
      },
    },
    // 5. Create inventory event
    {
      Put: {
        TableName: CONFIG.TABLES.INVENTORY_EVENTS,
        Item: {
          lotId: lot.lotId,
          eventId: formatEventId('RESERVATION_CREATED', claimId),
          type: 'RESERVATION_CREATED',
          actorId: auth.sub,
          createdAt: new Date().toISOString(),
          availableChange: -input.quantity,
          reservedChange: input.quantity,
          claimId,
        },
        ConditionExpression: 'attribute_not_exists(eventId)',
      },
    },
  ];

  await client.send(new TransactWriteCommand({
    TransactItems: transactions,
  }));

  // Return success result
  return {
    claimId,
    status: 'RESERVED',
    lotId: lot.lotId,
    needId: need.needId,
    quantity: input.quantity,
    expiresAt: expiryInfo.expiresAt,
    expiresAtMs: expiryInfo.expiresAtMs,
    reapAfterMs: expiryInfo.reapAfterMs,
    isReplay: false,
  };
}

function isRetryableError(error: any, attempt: number, maxAttempts: number): boolean {
  // TransactionCanceledException with ResourceNotFoundException for stock conditions
  if (error.name === 'TransactionCanceledException') {
    // If we've exceeded attempts, don't retry
    return attempt < maxAttempts;
  }

  // Throttling errors
  if (error.name === 'ProvisionedThroughputExceededException' ||
      error.name === 'ThrottlingException' ||
      error.code === 'ThrottlingException') {
    return true;
  }

  return false;
}

function calculateJitteredDelay(attempt: number): number {
  const baseDelay = CONFIG.BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
  const cappedDelay = Math.min(baseDelay, CONFIG.MAX_RETRY_DELAY_MS);
  const jitter = Math.random() * cappedDelay;
  return Math.min(cappedDelay, jitter);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function handleTransactionError(error: Error): never {
  // Parse transaction cancellation to determine the appropriate error
  if (error.name === 'TransactionCanceledException') {
    throw contentionRetryLaterError('Transaction conflict, please retry');
  }
  throw error;
}