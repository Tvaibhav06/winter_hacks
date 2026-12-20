/**
 * Blanket Run - DynamoDB Model Definitions
 * These interfaces match the DynamoDB table schemas from PRD section 9.
 */

import {
  InventoryItemType,
  ItemSize,
  ItemCondition,
  ClaimStatus,
} from '@blanket-run/shared';

// Re-export ClaimStatus from shared
export type { ClaimStatus };

// Users table
export interface User {
  userId: string;  // Cognito sub (PK)
  email: string;
  name: string;
  phone?: string;
  role: 'VOLUNTEER' | 'CP_MANAGER' | 'SHELTER_COORDINATOR' | 'ORGANIZER';
  shelterId?: string;
  collectionPointIds?: string[];
  createdAt: string;
}

export type UserRecord = User;

// CollectionPoints table
export interface CollectionPoint {
  cpId: string;  // PK
  name: string;
  address: string;
  lat: number;
  lng: number;
  active: boolean;
  createdAt: string;
}

// Shelters table
export interface Shelter {
  shelterId: string;  // PK
  name: string;
  address: string;
  lat: number;
  lng: number;
  active: boolean;
  createdAt: string;
}

// InventoryLots table
export interface InventoryLot {
  lotId: string;  // PK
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
  createdBy: string;  // Cognito sub
  createdAt: string;
}

// ShelterNeeds table with GSI byShelter
export interface ShelterNeed {
  needId: string;  // PK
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
  // GSI byShelter
  byShelterPK: string;  // shelterId
  byShelterSK: string;  // createdAt#needId
}

// Claims table with GSIs byVolunteer and byNeed
export interface Claim {
  claimId: string;  // PK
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
  // GSI byVolunteer
  byVolunteerPK: string;  // volunteerId
  byVolunteerSK: string;  // createdAt#claimId
  // GSI byNeed
  byNeedPK: string;  // needId
  byNeedSK: string;  // createdAt#claimId
}

export type ClaimRecord = Claim;

// ActiveReservations table
export interface ActiveReservation {
  lotId: string;  // PK
  reapAfterClaim: string;  // SK: ${reapAfterMs}#${claimId}
  reapAfterMs: number;
  claimId: string;
  qty: number;
  needId: string;
  expiresAt: string;
}

// InventoryEvents table (append-only)
export interface InventoryEvent {
  lotId: string;  // PK
  eventId: string;  // SK: ${eventType}#${claimId}
  type: 'RESERVATION_CREATED' | 'CANCELLATION' | 'COLLECTION' | 'DELIVERY' | 'DISPOSITION' | 'EXPIRY' | 'CORRECTION' | 'WRITE_OFF';
  actorId: string;  // Cognito sub
  createdAt: string;
  reason?: string;
  // Bucket deltas
  availableChange?: number;
  reservedChange?: number;
  inTransitChange?: number;
  deliveredChange?: number;
  writtenOffChange?: number;
  // Reference
  claimId?: string;
}