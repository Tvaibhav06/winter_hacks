/**
 * Blanket Run - Claim Handler
 * Handles POST /claims endpoint for claim creation.
 */

import { APIGatewayProxyEvent, Context, APIGatewayProxyResult } from 'aws-lambda';
import { authenticate, loadAuthContext } from '../auth';
import { validateClaimRequest, validateIdempotencyKey } from '../validation';
import { canClaim } from '../auth';
import { createClaim } from '../claimService';
import { generateRequestId } from '../config';
import { isVolunteer } from '../auth';

export async function handleCreateClaim(
  event: APIGatewayProxyEvent,
  _context: Context
): Promise<APIGatewayProxyResult> {
  const correlationId = generateRequestId();

  try {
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
    if (!isVolunteer(auth)) {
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

    // 4. Validate request body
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

    try {
      validateIdempotencyKey(idempotencyKey);
    } catch (e: any) {
      return {
        statusCode: 400,
        body: JSON.stringify({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: e.message,
            correlationId,
          },
        }),
      };
    }

    validateClaimRequest(body);

    // 5. Execute claim
    const result = await createClaim(auth, {
      userId: auth.sub,
      idempotencyKey,
      lotId: body.lotId,
      needId: body.needId,
      quantity: body.quantity,
    });

    // 6. Return success
    const response = {
      claimId: result.claimId,
      status: result.status,
      lotId: result.lotId,
      needId: result.needId,
      quantity: result.quantity,
      expiresAt: result.expiresAt,
    };

    // Check if this was an idempotency replay
    const isReplay = result.status === 'CANCELLED' || result.status === 'EXPIRED' || result.status === 'COLLECTED';

    return {
      statusCode: isReplay ? 200 : 201,
      headers: isReplay ? { 'Idempotent-Replay': 'true' } : {},
      body: JSON.stringify({
        success: true,
        data: response,
        meta: {
          timestamp: new Date().toISOString(),
          requestId: correlationId,
        },
      }),
    };
  } catch (error: any) {
    console.error('Claim creation error:', {
      error: error.message,
      stack: error.stack,
      correlationId,
      path: event.path,
      method: event.httpMethod,
    });

    // Handle known error types
    if (error.code === 'INSUFFICIENT_STOCK') {
      return {
        statusCode: 409,
        body: JSON.stringify({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            correlationId,
            details: error.details || { availableQty: error.details?.availableQty },
          },
        }),
      };
    }

    if (error.code === 'NEED_CAPACITY_EXCEEDED') {
      return {
        statusCode: 409,
        body: JSON.stringify({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            correlationId,
            details: error.details || { remainingQty: error.details?.remainingQty },
          },
        }),
      };
    }

    if (error.code === 'IDEMPOTENCY_KEY_REUSED') {
      return {
        statusCode: 409,
        body: JSON.stringify({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            correlationId,
          },
        }),
      };
    }

    if (error.code === 'CONTENTION_RETRY_LATER') {
      return {
        statusCode: 503,
        body: JSON.stringify({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            correlationId,
          },
        }),
      };
    }

    if (error.code === 'VALIDATION_ERROR' || error.code === 'UNAUTHENTICATED' || error.code === 'FORBIDDEN') {
      return {
        statusCode: error.httpStatus || 400,
        body: JSON.stringify({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            correlationId,
          },
        }),
      };
    }

    // Unknown error
    return {
      statusCode: 500,
      body: JSON.stringify({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred',
          correlationId,
        },
      }),
    };
  }
}