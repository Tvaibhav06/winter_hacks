/**
 * Blanket Run - Reaper Lambda
 * Scans ActiveReservations every minute and expires overdue claims.
 *
 * EventBridge Schedule: rate(1 minute)
 */

import { DynamoDBDocumentClient, QueryCommand, TransactWriteCommand, ScanCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { CONFIG, getDynamoDBClientConfig } from '../../api/src/config';
import { formatEventId } from '../../api/src/tables';

const client = new DynamoDBClient(getDynamoDBClientConfig());
const docClient = DynamoDBDocumentClient.from(client);

interface ReaperResult {
  expiredCount: number;
  errorCount: number;
  errors: Array<{ claimId: string; error: string }>;
  lastEvaluatedKey?: Record<string, unknown>;
}

interface ActiveReservation {
  lotId: string;
  reapAfterClaim: string;
  reapAfterMs: number;
  claimId: string;
  qty: number;
  needId: string;
  expiresAt: string;
}

interface ClaimRecord {
  claimId: string;
  lotId: string;
  needId: string;
  shelterId: string;
  qty: number;
  status: string;
  volunteerId: string;
  transitionTimestamps?: Record<string, string>;
}

interface InventoryLot {
  lotId: string;
  availableQty: number;
  reservedQty: number;
  totalQty: number;
}

interface ShelterNeed {
  needId: string;
  remainingQty: number;
  reservedQty: number;
  inTransitQty: number;
  deliveredQty: number;
  status: string;
}

export async function handler(event: any, context: { awsRequestId: string }): Promise<ReaperResult> {
  const result: ReaperResult = {
    expiredCount: 0,
    errorCount: 0,
    errors: [],
  };

  const now = Date.now();
  const nowIso = new Date().toISOString();
  const correlationId = context.awsRequestId;

  console.log(JSON.stringify({
    message: 'Reaper starting',
    timestamp: nowIso,
    requestId: correlationId,
    now,
  }));

  // Safety limit to prevent runaway scans
  const maxItems = 100;
  let processed = 0;

  try {
    // 1. Scan ActiveReservations for expired reservations
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    do {
      const scanResponse = await docClient.send(new ScanCommand({
        TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
        ProjectionExpression: 'lotId, reapAfterClaim, reapAfterMs, claimId, qty, needId, expiresAt',
        ExclusiveStartKey: lastEvaluatedKey,
        Limit: maxItems,
      }));

      const reservations = scanResponse.Items as ActiveReservation[] || [];
      lastEvaluatedKey = scanResponse.LastEvaluatedKey;

      for (const reservation of reservations) {
        processed++;

        // Check if expired (reapAfterMs <= now)
        if (reservation.reapAfterMs > now) {
          continue;  // Not yet expired
        }

        try {
          // Expire this reservation
          await expireReservation(reservation, nowIso, correlationId);
          result.expiredCount++;
        } catch (error: any) {
          result.errorCount++;
          result.errors.push({
            claimId: reservation.claimId,
            error: error.message,
          });
          console.error(JSON.stringify({
            message: 'Failed to expire reservation',
            claimId: reservation.claimId,
            error: error.message,
            requestId: correlationId,
          }));
        }
      }

      // If we have more items to process, continue
      if (lastEvaluatedKey) {
        console.log(JSON.stringify({
          message: 'Scanning more reservations',
          processed,
          requestId: correlationId,
        }));
      }

    } while (lastEvaluatedKey && processed < maxItems);

    console.log(JSON.stringify({
      message: 'Reaper completed',
      expiredCount: result.expiredCount,
      errorCount: result.errorCount,
      processed,
      requestId: correlationId,
    }));

  } catch (error: any) {
    console.error(JSON.stringify({
      message: 'Reaper failed',
      error: error.message,
      stack: error.stack,
      requestId: correlationId,
    }));

    result.errorCount++;
    result.errors.push({ claimId: 'SYSTEM', error: error.message });
  }

  return result;
}

async function expireReservation(
  reservation: ActiveReservation,
  timestamp: string,
  correlationId: string
): Promise<void> {
  // 1. Get the claim to verify status and fetch related data
  const claimResponse = await docClient.send(new GetCommand({
    TableName: CONFIG.TABLES.CLAIMS,
    Key: { claimId: reservation.claimId },
    ConsistentRead: true,
  }));

  const claim = claimResponse.Item as ClaimRecord | undefined;
  if (!claim) {
    console.warn(JSON.stringify({
      message: 'Claim not found during expiry',
      claimId: reservation.claimId,
      requestId: correlationId,
    }));
    return;
  }

  // 2. Only expire if still RESERVED
  if (claim.status !== 'RESERVED') {
    return;  // Already processed (collected, cancelled, etc.)
  }

  // 3. Get the lot for restoration
  const lotResponse = await docClient.send(new GetCommand({
    TableName: CONFIG.TABLES.INVENTORY_LOTS,
    Key: { lotId: claim.lotId },
    ConsistentRead: true,
  }));

  const lot = lotResponse.Item as InventoryLot | undefined;
  if (!lot) return;

  // 4. Get the need for restoration
  const needResponse = await docClient.send(new GetCommand({
    TableName: CONFIG.TABLES.SHELTER_NEEDS,
    Key: { needId: claim.needId },
    ConsistentRead: true,
  }));

  const need = needResponse.Item as ShelterNeed | undefined;
  if (!need) return;

  // 5. Execute the expiry transaction
  // This must be atomic: update claim status, restore lot, restore need, delete reservation, add event

  const transactions: any[] = [
    // Update claim: RESERVED -> EXPIRED
    {
      Put: {
        TableName: CONFIG.TABLES.CLAIMS,
        Item: {
          ...claim,
          status: 'EXPIRED',
          expiredAt: timestamp,
          transitionTimestamps: {
            ...claim.transitionTimestamps,
            expiredAt: timestamp,
          },
        },
        ConditionExpression: 'attribute_exists(claimId) AND #status = :reserved',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':reserved': 'RESERVED',
        },
      },
    },

    // Restore lot quantities: reservedQty decreases, availableQty increases
    {
      Update: {
        TableName: CONFIG.TABLES.INVENTORY_LOTS,
        Key: { lotId: lot.lotId },
        UpdateExpression: 'SET #av = #av + :q, #rs = #rs - :q',
        ExpressionAttributeNames: {
          '#av': 'availableQty',
          '#rs': 'reservedQty',
        },
        ExpressionAttributeValues: {
          ':q': claim.qty,
        },
      },
    },

    // Restore need quantities: reservedQty decreases, remainingQty increases
    {
      Update: {
        TableName: CONFIG.TABLES.SHELTER_NEEDS,
        Key: { needId: need.needId },
        UpdateExpression: 'SET remainingQty = if_not_exists(remainingQty, :zero) + :q, reservedQty = reservedQty - :q',
        ExpressionAttributeValues: {
          ':q': claim.qty,
          ':zero': 0,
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

    // Create inventory event
    {
      Put: {
        TableName: CONFIG.TABLES.INVENTORY_EVENTS,
        Item: {
          lotId: lot.lotId,
          eventId: formatEventId('EXPIRY', claim.claimId),
          type: 'EXPIRY',
          actorId: 'SYSTEM',
          createdAt: timestamp,
          reason: 'Hold expired after grace period',
          availableChange: claim.qty,
          reservedChange: -claim.qty,
          claimId: claim.claimId,
        },
        ConditionExpression: 'attribute_not_exists(eventId)',
      },
    },
  ];

  // Use TransactWriteItems for atomicity
  await docClient.send(new TransactWriteCommand({
    TransactItems: transactions,
  }));
}

// Export for testing
export default handler;