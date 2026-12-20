/**
 * Blanket Run - API Lambda Entry Point
 * Routes HTTP requests to the MVP route handlers.
 */

import { APIGatewayProxyEvent, Context, APIGatewayProxyResult } from 'aws-lambda';
import {
  handleGetMe,
  handleBrowseLots,
  handleGetLot,
  handleBrowseNeeds,
  handleCreateClaim,
  handleGetMyClaims,
  handleGetClaim,
  handleCancelClaim,
} from './routes';

export async function handler(event: APIGatewayProxyEvent, context: Context): Promise<APIGatewayProxyResult> {
  const v2Event = event as unknown as { rawPath?: string; requestContext?: { http?: { method?: string }; requestId?: string } };
  const path = event.path || v2Event.rawPath || '';
  const method = event.httpMethod || v2Event.requestContext?.http?.method || '';

  console.log(JSON.stringify({
    message: 'Incoming request',
    path,
    method,
    requestContext: event.requestContext?.requestId || v2Event.requestContext?.requestId,
    correlationId: context.awsRequestId,
  }));

  if (path === '/api/v1/me' && method === 'GET') {
    return handleGetMe(event, context);
  }

  if (path === '/api/v1/inventory-lots' && method === 'GET') {
    return handleBrowseLots(event, context);
  }

  const lotMatch = path.match(/^\/api\/v1\/inventory-lots\/([^/]+)$/);
  if (lotMatch && method === 'GET') {
    return handleGetLot(event, context, decodeURIComponent(lotMatch[1]));
  }

  if (path === '/api/v1/shelter-needs' && method === 'GET') {
    return handleBrowseNeeds(event, context);
  }

  if (path === '/api/v1/claims' && method === 'POST') {
    return handleCreateClaim(event, context);
  }

  if (path === '/api/v1/claims/mine' && method === 'GET') {
    return handleGetMyClaims(event, context);
  }

  const cancelMatch = path.match(/^\/api\/v1\/claims\/([^/]+)\/cancel$/);
  if (cancelMatch && method === 'POST') {
    return handleCancelClaim(event, context, decodeURIComponent(cancelMatch[1]));
  }

  const claimGetMatch = path.match(/^\/api\/v1\/claims\/([^/]+)$/);
  if (claimGetMatch && method === 'GET') {
    return handleGetClaim(event, context, decodeURIComponent(claimGetMatch[1]));
  }

  return {
    statusCode: 404,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Route ${method} ${path} not found`,
      },
    }),
  };
}

export {
  handleGetMe,
  handleBrowseLots,
  handleGetLot,
  handleBrowseNeeds,
  handleCreateClaim,
  handleGetMyClaims,
  handleGetClaim,
  handleCancelClaim,
};
