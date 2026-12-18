/**
 * Blanket Run - API Routes
 * All route handlers that the Lambda router dispatches to.
 * COMPLETE IMPLEMENTATION with DynamoDB transactions
 */

import { APIGatewayProxyEvent, Context, APIGatewayProxyResult } from 'aws-lambda';
import { authenticate, loadAuthContext } from './auth';
import { CONFIG } from './config';
import { getDynamoDBClient, getStronglyConsistentItem } from './dynamodb';
import { formatEventId, formatActiveResKey } from './tables';

const client = getDynamoDBClient();

/**
 * GET /api/v1/me
 * Get current user profile
 */
export async function handleGetMe(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId, error: authError } = await authenticate(event);
  if (!userId) {
    return {
      statusCode: 401,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
          correlationId,
        },
      }),
    };
  }

  const user = await getStronglyConsistentItem<any>(client, CONFIG.TABLES.USERS, { userId });

  if (!user) {
    return {
      statusCode: 404,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
          correlationId,
        },
      }),
    };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      success: true,
      data: {
        userId: user.userId,
        email: user.email,
        name: user.name,
        role: user.role,
        shelterId: user.shelterId,
        collectionPointIds: user.collectionPointIds || [],
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId: correlationId,
      },
    }),
  };
}

/**
 * GET /api/v1/inventory-lots
 * Browse lots with filters
 */
export async function handleBrowseLots(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId, error: authError } = await authenticate(event);
  if (!userId) {
    return {
      statusCode: 401,
      body: JSON.stringify({
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
      }),
    };
  }

  try {
    const response = await client.send({
      name: 'ScanCommand',
      TableName: CONFIG.TABLES.INVENTORY_LOTS,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        data: response.Items || [],
        meta: { timestamp: new Date().toISOString(), requestId: correlationId },
      }),
    };
  } catch (error) {
    console.error('Browse lots error:', error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'Failed to browse lots', correlationId },
      }),
    };
  }
}

/**
 * POST /api/v1/claims
 * Create a claim - COMPLETE with 5-item transaction
 */
export async function handleCreateClaim(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  // 1. Authenticate
  const { userId, error: authError } = await authenticate(event);
  if (!userId) {
    return {
      statusCode: 401,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Missing or invalid authorization header',
          correlationId,
        },
      }),
    };
  }

  // 2. Load auth context
  const auth = await loadAuthContext(userId);
  if (!auth) {
    return {
      statusCode: 401,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'User not found',
          correlationId,
        },
      }),
    };
  }

  // 3. Validate role
  if (auth.role !== 'VOLUNTEER') {
    return {
      statusCode: 403,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only volunteers can create claims',
          correlationId,
        },
      }),
    };
  }

  // 4. Validate request
  const body = JSON.parse(event.body || '{}');

  // Validate idempotency key
  const idempotencyKey = event.headers['Idempotency-Key'] || event.headers['idempotency-key'];
  if (!idempotencyKey) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Idempotency-Key header is required',
          correlationId,
        },
      }),
    };
  }

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(idempotencyKey)) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Idempotency-Key must be a valid UUID',
          correlationId,
        },
      }),
    };
  }

  if (!body.lotId || !body.needId || typeof body.quantity !== 'number' || body.quantity <= 0) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'lotId, needId and positive quantity are required',
          correlationId,
        },
      }),
    };
  }

  // 5. Execute claim with transaction
  try {
    const result = await createClaimTransaction(auth.sub, idempotencyKey, body.lotId, body.needId, body.quantity, correlationId);

    const statusCode = result.isReplay ? 200 : 201;
    const headers = result.isReplay ? { 'Idempotent-Replay': 'true' } : {};

    return {
      statusCode,
      headers,
      body: JSON.stringify({
        success: true,
        data: {
          claimId: result.claimId,
          status: result.status,
          lotId: body.lotId,
          needId: body.needId,
          quantity: body.quantity,
          expiresAt: result.expiresAt,
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId: correlationId,
        },
      }),
    };
  } catch (error: any) {
    console.error('Claim creation error:', error);
    return formatErrorResponse(error, correlationId);
  }
}

/**
 * Five-item claim transaction
 */
async function createClaimTransaction(
  userId: string,
  idempotencyKey: string,
  lotId: string,
  needId: string,
  quantity: number,
  correlationId: string
): Promise<any> {
  const now = Date.now();
  const crypto = require('crypto');

  // Generate deterministic claim ID
  const hash = crypto.createHash('sha256').update(`${userId}|CLAIM|${idempotencyKey}`).digest('hex');
  const claimId = `clm_${hash.substring(0, 32)}`;

  // Generate request hash
  const canonical = JSON.stringify({ lotId, needId, quantity }, Object.keys({ lotId, needId, quantity }).sort());
  const requestHash = crypto.createHash('sha256').update(canonical).digest('hex');

  // 1. Check for existing claim (idempotency)
  const existingClaim = await getStronglyConsistentItem<any>(client, CONFIG.TABLES.CLAIMS, { claimId });
  if (existingClaim) {
    if (existingClaim.requestHash === requestHash) {
      return { claimId, status: existingClaim.status, expiresAt: existingClaim.expiresAt, isReplay: true };
    } else {
      const error = new Error('Idempotency key reused with different payload');
      (error as any).code = 'IDEMPOTENCY_KEY_REUSED';
      throw error;
    }
  }

  // 2. Load lot and need
  const [lot, need] = await Promise.all([
    getStronglyConsistentItem<any>(client, CONFIG.TABLES.INVENTORY_LOTS, { lotId }),
    getStronglyConsistentItem<any>(client, CONFIG.TABLES.SHELTER_NEEDS, { needId }),
  ]);

  if (!lot) throw new Error('Lot not found');
  if (!need) throw new Error('Need not found');

  // 3. Validate stock and need capacity
  if (lot.availableQty < quantity) {
    const error = new Error(`Insufficient stock: available ${lot.availableQty}, requested ${quantity}`);
    (error as any).code = 'INSUFFICIENT_STOCK';
    (error as any).details = { lotId, availableQty: lot.availableQty, requestedQty: quantity };
    throw error;
  }

  if (need.status !== 'OPEN') {
    const error = new Error('Need is not OPEN');
    (error as any).code = 'NEED_CLOSED';
    throw error;
  }

  if (need.remainingQty < quantity) {
    const error = new Error(`Need capacity exceeded: remaining ${need.remainingQty}, requested ${quantity}`);
    (error as any).code = 'NEED_CAPACITY_EXCEEDED';
    (error as any).details = { needId, remainingQty: need.remainingQty, requestedQty: quantity };
    throw error;
  }

  // 4. Expire any overdue reservations for this lot
  await expireDueReservations(client, lotId, now);

  // 5. Calculate expiry
  const expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const expiresAtMs = expiresAt.getTime();
  const reapAfterMs = expiresAtMs + 10 * 60 * 1000; // 10 min grace

  // 6. Execute 5-item transaction
  const transactions: any[] = [
    // Update lot
    {
      Update: {
        TableName: CONFIG.TABLES.INVENTORY_LOTS,
        Key: { lotId },
        UpdateExpression: 'SET #av = #av - :q, #rs = #rs + :q',
        ExpressionAttributeNames: { '#av': 'availableQty', '#rs': 'reservedQty' },
        ExpressionAttributeValues: { ':q': quantity },
        ConditionExpression: 'attribute_exists(lotId) AND #av >= :q',
      },
    },
    // Update need
    {
      Update: {
        TableName: CONFIG.TABLES.SHELTER_NEEDS,
        Key: { needId },
        UpdateExpression: 'SET remainingQty = remainingQty - :q, reservedQty = reservedQty + :q',
        ExpressionAttributeValues: { ':q': quantity },
        ConditionExpression: 'attribute_exists(needId) AND status = :open AND remainingQty >= :q',
      },
    },
    // Create claim
    {
      Put: {
        TableName: CONFIG.TABLES.CLAIMS,
        Item: {
          claimId,
          lotId,
          cpId: lot.cpId,
          needId,
          shelterId: need.shelterId,
          volunteerId: userId,
          qty: quantity,
          status: 'RESERVED',
          expiresAt: expiresAt.toISOString(),
          expiresAtMs,
          requestHash,
          deliveredQty: 0,
          undeliveredQty: 0,
          transitionTimestamps: { reservedAt: new Date().toISOString() },
          byVolunteer: userId,
          byVolunteerSK: `${new Date().toISOString()}#${claimId}`,
          byNeed: needId,
          byNeedSK: `${new Date().toISOString()}#${claimId}`,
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
          reapAfterClaim: formatActiveResKey(reapAfterMs, claimId),
          reapAfterMs,
          claimId,
          qty: quantity,
          needId,
          expiresAt: expiresAt.toISOString(),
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
          actorId: userId,
          createdAt: new Date().toISOString(),
          availableChange: -quantity,
          reservedChange: quantity,
          claimId,
        },
        ConditionExpression: 'attribute_not_exists(eventId)',
      },
    },
  ];

  await client.send({
    name: 'TransactWriteItems',
    TransactItems: transactions,
  });

  return { claimId, status: 'RESERVED', expiresAt: expiresAt.toISOString(), isReplay: false };
}

/**
 * Expire due reservations for a lot
 */
async function expireDueReservations(client: any, lotId: string, now: number): Promise<void> {
  // Query active reservations for this lot
  const response = await client.send({
    name: 'QueryCommand',
    TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
    KeyConditionExpression: 'lotId = :lotId',
    ExpressionAttributeValues: { ':lotId': lotId },
    ConsistentRead: true,
  });

  const reservations = response.Items || [];
  const expired = reservations.filter((r: any) => r.reapAfterMs <= now);

  for (const reservation of expired) {
    try {
      await expireReservation(client, reservation, now);
    } catch (e) {
      console.error('Error expiring reservation:', e);
    }
  }
}

/**
 * Expires a single reservation
 */
async function expireReservation(client: any, reservation: any, now: number): Promise<void> {
  const claimId = reservation.claimId;

  const claim = await getStronglyConsistentItem<any>(client, CONFIG.TABLES.CLAIMS, { claimId });
  if (!claim || claim.status !== 'RESERVED') return;

  const lotId = reservation.lotId;
  const needId = reservation.needId;
  const qty = reservation.qty;
  const lot = await getStronglyConsistentItem<any>(client, CONFIG.TABLES.INVENTORY_LOTS, { lotId });
  const need = await getStronglyConsistentItem<any>(client, CONFIG.TABLES.SHELTER_NEEDS, { needId });

  if (!lot || !need) return;

  const timestamp = new Date().toISOString();

  await client.send({
    name: 'TransactWriteItems',
    TransactItems: [
      {
        Put: {
          TableName: CONFIG.TABLES.CLAIMS,
          Item: { ...claim, status: 'EXPIRED', expiredAt: timestamp },
          ConditionExpression: 'attribute_exists(claimId) AND #status = :reserved',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':reserved': 'RESERVED' }
        }
      },
      {
        Update: {
          TableName: CONFIG.TABLES.INVENTORY_LOTS,
          Key: { lotId },
          UpdateExpression: 'SET #av = #av + :q, #rs = #rs - :q',
          ExpressionAttributeNames: { '#av': 'availableQty', '#rs': 'reservedQty' },
          ExpressionAttributeValues: { ':q': qty }
        }
      },
      {
        Update: {
          TableName: CONFIG.TABLES.SHELTER_NEEDS,
          Key: { needId },
          UpdateExpression: 'SET remainingQty = if_not_exists(remainingQty, :zero) + :q, reservedQty = reservedQty - :q',
          ExpressionAttributeValues: { ':q': qty, ':zero': 0 }
        }
      },
      {
        Delete: {
          TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
          Key: { lotId, reapAfterClaim: reservation.reapAfterClaim }
        }
      },
      {
        Put: {
          TableName: CONFIG.TABLES.INVENTORY_EVENTS,
          Item: {
            lotId,
            eventId: formatEventId('EXPIRY', claimId),
            type: 'EXPIRY',
            actorId: 'SYSTEM',
            createdAt: timestamp,
            reason: 'Hold expired',
            availableChange: qty,
            reservedChange: -qty,
            claimId
          },
          ConditionExpression: 'attribute_not_exists(eventId)'
        }
      },
    ],
  });
}

/**
 * Format error response
 */
function formatErrorResponse(error: any, correlationId: string): APIGatewayProxyResult {
  const code = error.code || error.name || 'INTERNAL_ERROR';
  const message = error.message || 'Unknown error';

  const statusMap: Record<string, number> = {
    'VALIDATION_ERROR': 400,
    'UNAUTHENTICATED': 401,
    'FORBIDDEN': 403,
    'NOT_FOUND': 404,
    'INSUFFICIENT_STOCK': 409,
    'NEED_CAPACITY_EXCEEDED': 409,
    'NEED_CLOSED': 409,
    'INVALID_STATE_TRANSITION': 409,
    'IDEMPOTENCY_KEY_REUSED': 409,
    'VERSION_CONFLICT': 409,
    'CONTENTION_RETRY_LATER': 503,
    'RATE_LIMITED': 429,
  };

  return {
    statusCode: statusMap[code] || 500,
    body: JSON.stringify({
      success: false,
      error: { code, message, correlationId, details: error.details },
    }),
  };
}

// Export all handlers
export { handleGetMe, handleBrowseLots, handleCreateClaim };