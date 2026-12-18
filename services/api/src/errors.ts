/**
 * Blanket Run - Error Types and Handling
 */

export enum ErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNAUTHENTICATED = 'UNAUTHENTICATED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  INSUFFICIENT_STOCK = 'INSUFFICIENT_STOCK',
  NEED_CAPACITY_EXCEEDED = 'NEED_CAPACITY_EXCEEDED',
  NEED_CLOSED = 'NEED_CLOSED',
  INVALID_STATE_TRANSITION = 'INVALID_STATE_TRANSITION',
  IDEMPOTENCY_KEY_REUSED = 'IDEMPOTENCY_KEY_REUSED',
  VERSION_CONFLICT = 'VERSION_CONFLICT',
  CONTENTION_RETRY_LATER = 'CONTENTION_RETRY_LATER',
  RATE_LIMITED = 'RATE_LIMITED',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

export interface ApiError {
  code: ErrorCode;
  message: string;
  httpStatus: number;
  correlationId?: string;
  details?: Record<string, unknown>;
}

export class BlanketRunError extends Error {
  public readonly code: ErrorCode;
  public readonly httpStatus: number;
  public readonly correlationId?: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    httpStatus: number,
    correlationId?: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'BlanketRunError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.correlationId = correlationId;
    this.details = details;
  }

  toResponse(): {
    statusCode: number;
    body: {
      success: false;
      error: {
        code: string;
        message: string;
        correlationId?: string;
        details?: Record<string, unknown>;
      };
    };
  } {
    return {
      statusCode: this.httpStatus,
      body: {
        success: false,
        error: {
          code: this.code,
          message: this.message,
          correlationId: this.correlationId,
          details: this.details,
        },
      },
    };
  }
}

// Factory functions for common errors
export function validationError(message: string, details?: Record<string, unknown>): BlanketRunError {
  return new BlanketRunError(ErrorCode.VALIDATION_ERROR, message, 400, undefined, details);
}

export function unauthorizedError(message = 'Authentication required'): BlanketRunError {
  return new BlanketRunError(ErrorCode.UNAUTHENTICATED, message, 401);
}

export function forbiddenError(message = 'Access denied'): BlanketRunError {
  return new BlanketRunError(ErrorCode.FORBIDDEN, message, 403);
}

export function notFoundError(resource: string): BlanketRunError {
  return new BlanketRunError(ErrorCode.NOT_FOUND, `${resource} not found`, 404);
}

export function insufficientStockError(lotId: string, availableQty: number, requestedQty: number): BlanketRunError {
  return new BlanketRunError(
    ErrorCode.INSUFFICIENT_STOCK,
    `Insufficient stock for lot ${lotId}: available ${availableQty}, requested ${requestedQty}`,
    409,
    undefined,
    { lotId, availableQty, requestedQty }
  );
}

export function needCapacityError(needId: string, remainingQty: number, requestedQty: number): BlanketRunError {
  return new BlanketRunError(
    ErrorCode.NEED_CAPACITY_EXCEEDED,
    `Need capacity exceeded for need ${needId}: remaining ${remainingQty}, requested ${requestedQty}`,
    409,
    undefined,
    { needId, remainingQty, requestedQty }
  );
}

export function needClosedError(needId: string): BlanketRunError {
  return new BlanketRunError(ErrorCode.NEED_CLOSED, `Need ${needId} is not OPEN`, 409, undefined, { needId });
}

export function invalidStateError(operation: string, currentState: string, expectedState?: string): BlanketRunError {
  return new BlanketRunError(
    ErrorCode.INVALID_STATE_TRANSITION,
    `Cannot ${operation}: claim is in ${currentState}${expectedState ? ` (expected ${expectedState})` : ''}`,
    409,
    undefined,
    { currentState, expectedState }
  );
}

export function idempotencyKeyReusedError(message = 'Idempotency key used with different payload'): BlanketRunError {
  return new BlanketRunError(ErrorCode.IDEMPOTENCY_KEY_REUSED, message, 409);
}

export function versionConflictError(resource: string, message = 'Resource version conflict'): BlanketRunError {
  return new BlanketRunError(ErrorCode.VERSION_CONFLICT, message, 409, undefined, { resource });
}

export function contentionRetryLaterError(message = 'Request could not be safely completed, please retry'): BlanketRunError {
  return new BlanketRunError(ErrorCode.CONTENTION_RETRY_LATER, message, 503);
}

export function rateLimitedError(message = 'Rate limit exceeded'): BlanketRunError {
  return new BlanketRunError(ErrorCode.RATE_LIMITED, message, 429);
}

export function internalError(message = 'Internal server error', correlationId?: string): BlanketRunError {
  return new BlanketRunError(ErrorCode.INTERNAL_ERROR, message, 500, correlationId);
}

// Error middleware for Lambda handlers
export function handleApiError(error: unknown, correlationId?: string): BlanketRunError {
  if (error instanceof BlanketRunError) {
    return error;
  }

  console.error('Unhandled error:', error);
  return internalError('An unexpected error occurred', correlationId);
}