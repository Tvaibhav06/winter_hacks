/**
 * Blanket Run - API Routes (Volunteer MVP)
 * Implements core DynamoDB-backed endpoints for auth profile, inventory browsing,
 * open shelter needs, atomic claim creation, claim history/detail, and cancellation.
 */

import { APIGatewayProxyEvent, Context, APIGatewayProxyResult } from 'aws-lambda';
import {
  authenticate,
  canViewClaim,
  ensureUserProfile,
  loadAuthContext,
} from './auth';
import { CONFIG } from './config';
import {
  getDynamoDBClient,
  getStronglyConsistentItem,
  ScanCommand,
  QueryCommand,
  TransactWriteCommand,
} from './dynamodb';
import { formatEventId } from './tables';
import { handleCreateClaim as createClaimHandler } from './handlers/claimHandler';

function jsonResponse(statusCode: number, body: Record<string, unknown>, headers?: Record<string, string>): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      ...(headers || {}),
    },
    body: JSON.stringify(body),
  };
}

/**
 * GET /api/v1/me
 * Get or auto-provision current user profile from Cognito sub
 */
export async function handleGetMe(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId, claims } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required',
        correlationId,
      },
    });
  }

  try {
    const user = await ensureUserProfile(claims || { sub: userId });

    return jsonResponse(200, {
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
    });
  } catch (error) {
    console.error('GET /api/v1/me error:', error);
    return jsonResponse(500, {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to load user profile',
        correlationId,
      },
    });
  }
}

/**
 * GET /api/v1/inventory-lots
 * Browse real DynamoDB lots with optional filters
 */
export async function handleBrowseLots(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
    });
  }

  try {
    const client = getDynamoDBClient();
    const response = await client.send(
      new ScanCommand({
        TableName: CONFIG.TABLES.INVENTORY_LOTS,
      })
    );

    const qs = event.queryStringParameters || {};
    let items = (response.Items || []) as Array<Record<string, any>>;

    if (qs.itemType && qs.itemType !== 'ALL') {
      items = items.filter((item) => item.itemType === qs.itemType);
    }
    if (qs.size && qs.size !== 'ALL') {
      items = items.filter((item) => item.size === qs.size);
    }
    if (qs.condition && qs.condition !== 'ALL') {
      items = items.filter((item) => item.condition === qs.condition);
    }
    if (qs.availableOnly === 'true') {
      items = items.filter((item) => Number(item.availableQty) > 0);
    }

    return jsonResponse(200, {
      success: true,
      data: items,
      meta: { timestamp: new Date().toISOString(), requestId: correlationId },
    });
  } catch (error) {
    console.error('Browse lots error:', error);
    return jsonResponse(500, {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to browse lots', correlationId },
    });
  }
}

/**
 * GET /api/v1/inventory-lots/{lotId}
 * Get lot detail
 */
export async function handleGetLot(
  event: APIGatewayProxyEvent,
  context: Context,
  lotId: string
): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
    });
  }

  try {
    const client = getDynamoDBClient();
    const lot = await getStronglyConsistentItem<Record<string, any>>(
      client,
      CONFIG.TABLES.INVENTORY_LOTS,
      { lotId }
    );

    if (!lot) {
      return jsonResponse(404, {
        success: false,
        error: { code: 'NOT_FOUND', message: `Lot ${lotId} not found`, correlationId },
      });
    }

    return jsonResponse(200, {
      success: true,
      data: lot,
      meta: { timestamp: new Date().toISOString(), requestId: correlationId },
    });
  } catch (error) {
    console.error('Get lot error:', error);
    return jsonResponse(500, {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load lot', correlationId },
    });
  }
}

/**
 * GET /api/v1/shelter-needs
 * Browse OPEN shelter needs
 */
export async function handleBrowseNeeds(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
    });
  }

  try {
    const client = getDynamoDBClient();
    const response = await client.send(
      new ScanCommand({
        TableName: CONFIG.TABLES.SHELTER_NEEDS,
      })
    );

    const qs = event.queryStringParameters || {};
    let items = ((response.Items || []) as Array<Record<string, any>>).filter(
      (n) => n.status === 'OPEN'
    );

    if (qs.itemType && qs.itemType !== 'ALL') {
      items = items.filter((n) => n.itemType === qs.itemType);
    }
    if (qs.size && qs.size !== 'ALL') {
      items = items.filter((n) => !n.size || n.size === qs.size);
    }

    items.sort((a, b) => Number(a.priority || 99) - Number(b.priority || 99));

    return jsonResponse(200, {
      success: true,
      data: items,
      meta: { timestamp: new Date().toISOString(), requestId: correlationId },
    });
  } catch (error) {
    console.error('Browse needs error:', error);
    return jsonResponse(500, {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to browse shelter needs', correlationId },
    });
  }
}

/**
 * POST /api/v1/claims
 * Delegates to atomic 5-item claim transaction handler with contention retries.
 */
export async function handleCreateClaim(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  return createClaimHandler(event, context);
}

/**
 * GET /api/v1/claims/mine
 * List the calling volunteer's claims using byVolunteer GSI
 */
export async function handleGetMyClaims(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId, claims: tokenClaims } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
    });
  }

  try {
    const client = getDynamoDBClient();
    let auth = await loadAuthContext(userId);
    if (!auth) {
      const profile = await ensureUserProfile(tokenClaims || { sub: userId });
      auth = {
        sub: profile.userId,
        role: profile.role,
        shelterId: profile.shelterId,
        collectionPointIds: profile.collectionPointIds,
      };
    }

    const response = await client.send(
      new QueryCommand({
        TableName: CONFIG.TABLES.CLAIMS,
        IndexName: 'byVolunteer',
        KeyConditionExpression: 'byVolunteer = :v',
        ExpressionAttributeValues: {
          ':v': auth.sub,
        },
        ScanIndexForward: false,
      })
    );

    return jsonResponse(200, {
      success: true,
      data: response.Items || [],
      meta: { timestamp: new Date().toISOString(), requestId: correlationId },
    });
  } catch (error) {
    console.error('Get my claims error:', error);
    return jsonResponse(500, {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load claims', correlationId },
    });
  }
}

/**
 * GET /api/v1/claims/{claimId}
 * Get claim details
 */
export async function handleGetClaim(
  event: APIGatewayProxyEvent,
  context: Context,
  claimId: string
): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
    });
  }

  try {
    const client = getDynamoDBClient();
    const auth = await loadAuthContext(userId);
    if (!auth) {
      return jsonResponse(401, {
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'User not found', correlationId },
      });
    }

    const claim = await getStronglyConsistentItem<Record<string, any>>(
      client,
      CONFIG.TABLES.CLAIMS,
      { claimId }
    );

    if (!claim) {
      return jsonResponse(404, {
        success: false,
        error: { code: 'NOT_FOUND', message: 'Claim not found', correlationId },
      });
    }

    if (!canViewClaim(auth, claim as any)) {
      return jsonResponse(403, {
        success: false,
        error: { code: 'FORBIDDEN', message: 'You do not have access to this claim', correlationId },
      });
    }

    return jsonResponse(200, {
      success: true,
      data: claim,
      meta: { timestamp: new Date().toISOString(), requestId: correlationId },
    });
  } catch (error) {
    console.error('Get claim error:', error);
    return jsonResponse(500, {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load claim', correlationId },
    });
  }
}

/**
 * POST /api/v1/claims/{claimId}/cancel
 * Cancel a RESERVED claim and atomically restore lot and need counters.
 */
export async function handleCancelClaim(
  event: APIGatewayProxyEvent,
  context: Context,
  claimId: string
): Promise<APIGatewayProxyResult> {
  const correlationId = context.awsRequestId;

  const { userId } = await authenticate(event);
  if (!userId) {
    return jsonResponse(401, {
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Authentication required', correlationId },
    });
  }

  try {
    const client = getDynamoDBClient();
    const auth = await loadAuthContext(userId);
    if (!auth) {
      return jsonResponse(401, {
        success: false,
        error: { code: 'UNAUTHENTICATED', message: 'User not found', correlationId },
      });
    }

    const claim = await getStronglyConsistentItem<Record<string, any>>(
      client,
      CONFIG.TABLES.CLAIMS,
      { claimId }
    );

    if (!claim) {
      return jsonResponse(404, {
        success: false,
        error: { code: 'NOT_FOUND', message: 'Claim not found', correlationId },
      });
    }

    if (auth.role !== 'ORGANIZER' && claim.volunteerId !== auth.sub) {
      return jsonResponse(403, {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only the claimant or organizer can cancel this claim', correlationId },
      });
    }

    if (claim.status !== 'RESERVED') {
      return jsonResponse(409, {
        success: false,
        error: {
          code: 'INVALID_STATE_TRANSITION',
          message: `Cannot cancel claim in status ${claim.status}`,
          correlationId,
        },
      });
    }

    const activeResQuery = await client.send(
      new QueryCommand({
        TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
        KeyConditionExpression: 'lotId = :lotId',
        ExpressionAttributeValues: { ':lotId': claim.lotId },
        ConsistentRead: true,
      })
    );
    const activeRes = (activeResQuery.Items || []).find((r: any) => r.claimId === claimId);

    const nowIso = new Date().toISOString();
    const transactItems: any[] = [
      {
        Update: {
          TableName: CONFIG.TABLES.CLAIMS,
          Key: { claimId },
          UpdateExpression: 'SET #status = :cancelled, cancelledAt = :now',
          ConditionExpression: 'attribute_exists(claimId) AND #status = :reserved',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':cancelled': 'CANCELLED',
            ':reserved': 'RESERVED',
            ':now': nowIso,
          },
        },
      },
      {
        Update: {
          TableName: CONFIG.TABLES.INVENTORY_LOTS,
          Key: { lotId: claim.lotId },
          UpdateExpression: 'SET #av = #av + :q, #rs = #rs - :q',
          ConditionExpression: 'attribute_exists(lotId) AND #rs >= :q',
          ExpressionAttributeNames: { '#av': 'availableQty', '#rs': 'reservedQty' },
          ExpressionAttributeValues: { ':q': claim.qty },
        },
      },
      {
        Update: {
          TableName: CONFIG.TABLES.SHELTER_NEEDS,
          Key: { needId: claim.needId },
          UpdateExpression: 'SET remainingQty = remainingQty + :q, reservedQty = reservedQty - :q',
          ConditionExpression: 'attribute_exists(needId) AND reservedQty >= :q',
          ExpressionAttributeValues: { ':q': claim.qty },
        },
      },
      {
        Put: {
          TableName: CONFIG.TABLES.INVENTORY_EVENTS,
          Item: {
            lotId: claim.lotId,
            eventId: formatEventId('CANCELLATION', claimId),
            type: 'CANCELLATION',
            actorId: auth.sub,
            createdAt: nowIso,
            reason: 'Cancelled by user',
            availableChange: claim.qty,
            reservedChange: -claim.qty,
            claimId,
          },
          ConditionExpression: 'attribute_not_exists(eventId)',
        },
      },
    ];

    if (activeRes) {
      transactItems.push({
        Delete: {
          TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
          Key: {
            lotId: activeRes.lotId,
            reapAfterClaim: activeRes.reapAfterClaim,
          },
        },
      });
    }

    await client.send(new TransactWriteCommand({ TransactItems: transactItems }));

    return jsonResponse(200, {
      success: true,
      data: {
        ...claim,
        status: 'CANCELLED',
        cancelledAt: nowIso,
      },
      meta: { timestamp: nowIso, requestId: correlationId },
    });
  } catch (error: any) {
    console.error('Cancel claim error:', error);
    if (error?.name === 'TransactionCanceledException') {
      return jsonResponse(409, {
        success: false,
        error: {
          code: 'INVALID_STATE_TRANSITION',
          message: 'Claim is no longer in RESERVED state',
          correlationId,
        },
      });
    }
    return jsonResponse(500, {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to cancel claim', correlationId },
    });
  }
}
