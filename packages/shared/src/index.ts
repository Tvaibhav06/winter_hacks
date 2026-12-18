/**
 * Blanket Run - Shared Types and Enums
 * These types are shared between frontend and backend.
 * Do not mutate these directly; use the DynamoDB-backed API.
 */

// User role enum
export type UserRole = 'VOLUNTEER' | 'CP_MANAGER' | 'SHELTER_COORDINATOR' | 'ORGANIZER';

// Claim status enum
export type ClaimStatus =
  | 'RESERVED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'COLLECTED'
  | 'DELIVERED'
  | 'DISPOSITION_PENDING'
  | 'PARTIALLY_DELIVERED'
  | 'FAILED';

// Lot bucket names
export const LotBuckets = ['availableQty', 'reservedQty', 'inTransitQty', 'deliveredQty', 'writtenOffQty'] as const;

// Need accounting buckets
export const NeedBuckets = ['reservedQty', 'inTransitQty', 'deliveredQty'] as const;

// Inventory lot type enum
export type InventoryItemType = 'BLANKET' | 'JACKET';

// Item size enum
export type ItemSize = 'ADULT' | 'CHILD';

// Condition enum
export type ItemCondition = 'NEW' | 'GOOD' | 'FAIR' | 'DAMAGED';

// Collection point attributes
export interface CollectionPointAttributes {
  name: string;
  address: string;
  lat: number;
  lng: number;
  active?: boolean;
}

// Shelter attributes
export interface ShelterAttributes {
  name: string;
  address: string;
  lat: number;
  lng: number;
  active?: boolean;
}

// Inventory lot record (DynamoDB item interface)
export interface InventoryLot {
  lotId: string;
  cpId: string;
  itemType: InventoryItemType;
  size?: ItemSize;
  condition: ItemCondition;
  totalQty: number;
  availableQty: number;
  reservedQty: number;
  inTransitQty: number;
  deliveredQty: number;
  writtenOffQty: number;
  createdBy: string;
  createdAt: string;
}

// Shelter need record (DynamoDB item interface)
export interface ShelterNeed {
  needId: string;
  shelterId: string;
  itemType: InventoryItemType;
  size?: ItemSize;
  requiredQty: number;
  remainingQty: number;
  reservedQty: number;
  inTransitQty: number;
  deliveredQty: number;
  priority: number;
  deadline?: string;
  status: 'OPEN' | 'WITHDRAWN';
  version: number;
  createdAt: string;
  updatedAt: string;
}

// Claim record (DynamoDB item interface)
export interface ClaimRecord {
  claimId: string;
  lotId: string;
  cpId: string;
  needId: string;
  shelterId: string;
  volunteerId: string;
  qty: number;
  status: ClaimStatus;
  expiresAt: string;
  expiresAtMs: number;
  requestHash: string;
  deliveredQty: number;
  undeliveredQty: number;
  disposition?: 'RETURN_TO_LOT' | 'WRITE_OFF';
  transitionTimestamps: {
    reservedAt?: string;
    collectedAt?: string;
    deliveredAt?: string;
    dispositionAt?: string;
  };
  inventoryEventId?: string;
}

// Active reservation record
export interface ActiveReservation {
  lotId: string;
  reapAfterClaim: string;  // Format: `${reapAfterMs}#claimId`
  reapAfterMs: number;
  claimId: string;
  qty: number;
  needId: string;
  expiresAt: string;
}

// Inventory event record (append-only)
export interface InventoryEvent {
  lotId: string;
  eventId: string;  // Format: `${type}#claimId`
  type: 'RESERVATION_CREATED' | 'CANCELLATION' | 'COLLECTION' | 'DELIVERY' | 'DISPOSITION' | 'EXPIRY' | 'CORRECTION' | 'WRITE_OFF';
  actorId: string;  // Cognito sub
  createdAt: string;
  reason?: string;
  bucketDeltas?: {
    availableChange?: number;
    reservedChange?: number;
    inTransitChange?: number;
    deliveredChange?: number;
    writtenOffChange?: number;
  };
}

// Authorization context from JWT
export interface AuthContext {
  sub: string;  // Cognito user pool sub
  role: UserRole;
  // Resource-specific claims
  collectionPointIds?: string[];
  shelterId?: string;
}

// Claim creation request DTO
export interface ClaimRequestDTO {
  lotId: string;
  needId: string;
  quantity: number;
}

// Need edit request DTO
export interface NeedEditDTO {
  needId: string;
  requiredQty?: number;
  priority?: number;
  deadline?: string;
  version: number;
}

// Claim cancel/collect/delivery request DTO
export interface ClaimTransitionRequest {
  claimId: string;
  deliveredQuantity?: number;  // For delivery report
}

// Available stock adjustment request DTO
export interface StockAdjustmentRequest {
  lotId: string;
  delta: number;  // Positive or negative change to availableQty
  reason: string;  // Required for audit
  actorId: string;  // Cognito sub
}

// Over-commitment state
export interface OverCommitmentState {
  needId: string;
  overCommittedQty: number;
  affectedClaimIds: string[];
}

// Distance sort option
export interface DistanceSortOption {
  collectionPointId: string;
  distanceKm: number;
}

// API response envelope
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: {
    code: string;
    message: string;
    correlationId?: string;
  };
  meta?: {
    timestamp: string;
    requestId?: string;
    pollingInterval?: number;
  };
}