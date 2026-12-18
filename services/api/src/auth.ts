/**
 * Blanket Run - Authentication and Authorization
 */

import { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { getDynamoDBClient, getStronglyConsistentItem } from './dynamodb';
import { CONFIG } from './config';
import { unauthorizedError, forbiddenError, notFoundError } from './errors';
import { AuthContext, UserRole } from '@blanket-run/shared';

// Environment variable for Cognito user pool
const COGNITO_USER_POOL_ID = process.env.COGNITO_USER_POOL_ID || 'us-east-1_test';
const COGNITO_CLIENT_ID = process.env.COGNITO_CLIENT_ID || 'client-id';

// Check if running in local dev mode
const IS_LOCAL = process.env.AWS_SAM_LOCAL || process.env.AWS_LAMBDA_FUNCTION_NAME === undefined;

export interface LambdaContext {
  event: APIGatewayProxyEvent;
  context: Context;
  auth: AuthContext | null;
  correlationId: string;
}

// Load authenticated user from DynamoDB
export async function loadAuthContext(userId: string): Promise<AuthContext | null> {
  const client = getDynamoDBClient();

  const user = await getStronglyConsistentItem<{
    sub: string;
    email: string;
    name: string;
    phone?: string;
    role: UserRole;
    shelterId?: string;
    collectionPointIds?: string[];
  }>(
    client,
    CONFIG.TABLES.USERS,
    { userId }
  );

  if (!user) {
    return null;
  }

  return {
    sub: user.sub,
    role: user.role,
    shelterId: user.shelterId,
    collectionPointIds: user.collectionPointIds || [],
  };
}

// Extract and validate JWT from event
export function extractJwt(event: APIGatewayProxyEvent): string | null {
  const authHeader = event.headers.Authorization || event.headers.authorization;

  if (!authHeader) {
    return null;
  }

  // JWT should be in format "Bearer <token>"
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null;
  }

  return parts[1];
}

// Simple JWT decode (for development - in production, use proper JWT verification)
export async function verifyToken(token: string): Promise<string | null> {
  // In local development or when AWS_LAMBDA_EXECUTION_ENV is not set
  // We'll decode the JWT without signature verification for testing purposes
  // In production, this should use the Cognito JWKS endpoint

  try {
    // Base64url decode the payload
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/').replace(/[^+/*/]/g, '') + '==', 'base64').toString());

    return payload.sub || null;
  } catch (e) {
    return null;
  }
}

// Middleware to authenticate request
export async function authenticate(event: APIGatewayProxyEvent): Promise<{ userId: string | null; error?: Error }> {
  const token = extractJwt(event);

  if (!token) {
    return { userId: null, error: unauthorizedError('Missing or invalid authorization header') };
  }

  const userId = await verifyToken(token);

  if (!userId) {
    return { userId: null, error: unauthorizedError('Invalid or expired token') };
  }

  return { userId };
}

// Check if user has ORGANIZER role
export function isOrganizer(auth: AuthContext): boolean {
  return auth.role === 'ORGANIZER';
}

// Check if user has VOLUNTEER role
export function isVolunteer(auth: AuthContext): boolean {
  return auth.role === 'VOLUNTEER';
}

// Check if user has CP_MANAGER role and owns the collection point
export function canManageCollectionPoint(auth: AuthContext, cpId: string): boolean {
  if (auth.role !== 'CP_MANAGER' && auth.role !== 'ORGANIZER') {
    return false;
  }

  if (auth.role === 'ORGANIZER') {
    return true;
  }

  return auth.collectionPointIds?.includes(cpId) ?? false;
}

// Check if user has SHELTER_COORDINATOR role and owns the shelter
export function canManageShelter(auth: AuthContext, shelterId: string): boolean {
  if (auth.role !== 'SHELTER_COORDINATOR' && auth.role !== 'ORGANIZER') {
    return false;
  }

  if (auth.role === 'ORGANIZER') {
    return true;
  }

  return auth.shelterId === shelterId;
}

// Check if user can claim (must be VOLUNTEER)
export function canClaim(auth: AuthContext): boolean {
  return auth.role === 'VOLUNTEER';
}

// Check if user can view a claim
export function canViewClaim(auth: AuthContext, claim: { volunteerId: string; shelterId: string; needId: string }): boolean {
  if (auth.role === 'ORGANIZER') {
    return true;
  }

  if (auth.role === 'VOLUNTEER' && auth.sub === claim.volunteerId) {
    return true;
  }

  // Shelter coordinator can view claims against their shelter's needs
  if (auth.role === 'SHELTER_COORDINATOR' && auth.shelterId === claim.shelterId) {
    return true;
  }

  return false;
}