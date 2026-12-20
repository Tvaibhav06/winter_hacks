/**
 * Blanket Run - Authentication and Authorization
 */

import { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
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
    userId: string;
    sub?: string;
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
    sub: user.sub || user.userId,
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

export interface DecodedTokenClaims {
  sub: string;
  email?: string;
  name?: string;
}

export function decodeJwtClaims(token: string): DecodedTokenClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return null;
    }
    if (!payload.sub || typeof payload.sub !== 'string') {
      return null;
    }

    return {
      sub: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      name: typeof payload.name === 'string' ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}

// Simple JWT decode (for development - API Gateway HttpJwtAuthorizer validates signature in AWS)
export async function verifyToken(token: string): Promise<string | null> {
  return decodeJwtClaims(token)?.sub || null;
}

// Ensure user exists in DynamoDB Users table (defaults newly signed-up Cognito users to VOLUNTEER)
export async function ensureUserProfile(claims: DecodedTokenClaims): Promise<{
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  shelterId?: string;
  collectionPointIds: string[];
}> {
  const client = getDynamoDBClient();
  const existing = await getStronglyConsistentItem<{
    userId: string;
    email: string;
    name: string;
    role: UserRole;
    shelterId?: string;
    collectionPointIds?: string[];
  }>(client, CONFIG.TABLES.USERS, { userId: claims.sub });

  if (existing) {
    return {
      userId: existing.userId,
      email: existing.email,
      name: existing.name,
      role: existing.role,
      shelterId: existing.shelterId,
      collectionPointIds: existing.collectionPointIds || [],
    };
  }

  const newUser = {
    userId: claims.sub,
    email: claims.email || `${claims.sub}@volunteer.blanket-run.local`,
    name: claims.name || claims.email?.split('@')[0] || 'Volunteer',
    role: 'VOLUNTEER' as UserRole,
    collectionPointIds: [] as string[],
    createdAt: new Date().toISOString(),
  };

  try {
    await client.send(
      new PutCommand({
        TableName: CONFIG.TABLES.USERS,
        Item: newUser,
        ConditionExpression: 'attribute_not_exists(userId)',
      })
    );
    return newUser;
  } catch (err: any) {
    if (err?.name === 'ConditionalCheckFailedException') {
      const raced = await getStronglyConsistentItem<any>(client, CONFIG.TABLES.USERS, { userId: claims.sub });
      if (raced) {
        return {
          userId: raced.userId,
          email: raced.email,
          name: raced.name,
          role: raced.role,
          shelterId: raced.shelterId,
          collectionPointIds: raced.collectionPointIds || [],
        };
      }
    }
    throw err;
  }
}

// Middleware to authenticate request
export async function authenticate(
  event: APIGatewayProxyEvent
): Promise<{ userId: string | null; claims?: DecodedTokenClaims; error?: Error }> {
  const token = extractJwt(event);

  if (!token) {
    const gwClaims = (event.requestContext as any)?.authorizer?.jwt?.claims;
    if (gwClaims?.sub && typeof gwClaims.sub === 'string') {
      const claims: DecodedTokenClaims = {
        sub: gwClaims.sub,
        email: typeof gwClaims.email === 'string' ? gwClaims.email : undefined,
        name: typeof gwClaims.name === 'string' ? gwClaims.name : undefined,
      };
      return { userId: claims.sub, claims };
    }
    return { userId: null, error: unauthorizedError('Missing or invalid authorization header') };
  }

  const claims = decodeJwtClaims(token);

  if (!claims) {
    return { userId: null, error: unauthorizedError('Invalid or expired token') };
  }

  return { userId: claims.sub, claims };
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