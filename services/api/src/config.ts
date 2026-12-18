/**
 * Blanket Run - API Lambda Configuration
 * Environment variables are injected by the Lambda runtime.
 */

export const CONFIG = {
  // AWS Region
  AWS_REGION: process.env.AWS_REGION || 'ap-south-1',

  // Table names
  TABLES: {
    USERS: process.env.USERS_TABLE || 'BlanketRunUsers',
    COLLECTION_POINTS: process.env.COLLECTION_POINTS_TABLE || 'BlanketRunCollectionPoints',
    SHELTERS: process.env.SHELTERS_TABLE || 'BlanketRunShelters',
    INVENTORY_LOTS: process.env.INVENTORY_LOTS_TABLE || 'BlanketRunInventoryLots',
    SHELTER_NEEDS: process.env.SHELTER_NEEDS_TABLE || 'BlanketRunShelterNeeds',
    CLAIMS: process.env.CLAIMS_TABLE || 'BlanketRunClaims',
    ACTIVE_RESERVATIONS: process.env.ACTIVE_RESERVATIONS_TABLE || 'BlanketRunActiveReservations',
    INVENTORY_EVENTS: process.env.INVENTORY_EVENTS_TABLE || 'BlanketRunInventoryEvents',
  },

  // Claim hold duration (3 hours in milliseconds)
  CLAIM_HOLD_DURATION_MS: 3 * 60 * 60 * 1000,

  // Grace period for expiry (10 minutes in milliseconds)
  CLAIM_GRACE_PERIOD_MS: 10 * 60 * 1000,

  // Retry configuration
  MAX_RETRY_ATTEMPTS: 8,
  BASE_RETRY_DELAY_MS: 25,
  MAX_RETRY_DELAY_MS: 400,

  // Polling interval for clients (seconds)
  DEFAULT_POLLING_INTERVAL: 5,

  // CORS
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS?.split(',') || ['*'],
} as const;

// DynamoDB client configuration
export interface DynamoDBClientConfig {
  region: string;
  endpoint?: string;  // For local development
}

export function getDynamoDBClientConfig(): DynamoDBClientConfig {
  const config: DynamoDBClientConfig = {
    region: CONFIG.AWS_REGION,
  };

  // Local development endpoint
  if (process.env.DYNAMODB_ENDPOINT) {
    config.endpoint = process.env.DYNAMODB_ENDPOINT;
  }

  return config;
}

// Environment detection
export function isDevelopment(): boolean {
  return process.env.NODE_ENV !== 'production';
}

// Request ID generation
export function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
}