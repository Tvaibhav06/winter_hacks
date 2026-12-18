/**
 * Blanket Run - API Lambda Entry Point
 * Routes HTTP requests to appropriate handlers.
 */

import { APIGatewayProxyEvent, Context, APIGatewayProxyResult } from 'aws-lambda';
import {
  handleGetMe,
  handleBrowseLots,
  handleCreateClaim,
} from './routes';

// Route dispatcher
export async function handler(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const path = event.path;
  const method = event.httpMethod;

  console.log(JSON.stringify({
    message: 'Incoming request',
    path,
    method,
    requestContext: event.requestContext?.requestId,
    correlationId: context.awsRequestId,
  }));

  // Route: POST /api/v1/claims
  if (path === '/api/v1/claims' && method === 'POST') {
    return handleCreateClaim(event, context);
  }

  // Route: GET /api/v1/me
  if (path === '/api/v1/me' && method === 'GET') {
    return handleGetMe(event, context);
  }

  // Route: GET /api/v1/inventory-lots
  if (path === '/api/v1/inventory-lots' && method === 'GET') {
    return handleBrowseLots(event, context);
  }

  // Route: POST /api/v1/inventory-lots
  if (path === '/api/v1/inventory-lots' && method === 'POST') {
    return handleCreateLot(event, context);
  }

  // Route: GET /api/v1/inventory-lots/{lotId}
  const lotMatch = path.match(/^\/api\/v1\/inventory-lots\/(.+)$/);
  if (lotMatch && method === 'GET') {
    return handleGetLot(event, context, lotMatch[1]);
  }

  // Route: GET /api/v1/shelter-needs
  if (path === '/api/v1/shelter-needs' && method === 'GET') {
    return handleBrowseNeeds(event, context);
  }

  // Route: POST /api/v1/shelter-needs
  if (path === '/api/v1/shelter-needs' && method === 'POST') {
    return handleCreateNeed(event, context);
  }

  // Route: POST /api/v1/claims/{claimId}/cancel
  const cancelMatch = path.match(/^\/api\/v1\/claims\/(.+)\/cancel$/);
  if (cancelMatch && method === 'POST') {
    return handleCancelClaim(event, context);
  }

  // Route: GET /api/v1/claims/mine
  if (path === '/api/v1/claims/mine' && method === 'GET') {
    return handleGetMyClaims(event, context);
  }

  // Route: GET /api/v1/claims/{claimId}
  const claimGetMatch = path.match(/^\/api\/v1\/claims\/(.+)$/);
  if (claimGetMatch && method === 'GET') {
    return handleGetClaim(event, context, claimGetMatch[1]);
  }

  // Not found
  return {
    statusCode: 404,
    body: JSON.stringify({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${method} ${path} not found`,
      },
    }),
  };
}

// Handler implementations
async function handleCreateLot(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Create lot not implemented' },
    }),
  };
}

async function handleGetLot(event: APIGatewayProxyEvent, context: Context, lotId: string): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Get lot not implemented' },
    }),
  };
}

async function handleBrowseNeeds(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Browse needs not implemented' },
    }),
  };
}

async function handleCreateNeed(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Create need not implemented' },
    }),
  };
}

async function handleCancelClaim(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Cancel claim not implemented' },
    }),
  };
}

async function handleGetMyClaims(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Get my claims not implemented' },
    }),
  };
}

async function handleGetClaim(event: APIGatewayProxyEvent, context: Context, claimId: string): Promise<APIGatewayProxyResult> {
  return {
    statusCode: 501,
    body: JSON.stringify({
      success: false,
      error: { code: 'NOT_IMPLEMENTED', message: 'Get claim not implemented' },
    }),
  };
}

// Export for testing
export {
  handleGetMe,
  handleBrowseLots,
  handleCreateClaim,
};