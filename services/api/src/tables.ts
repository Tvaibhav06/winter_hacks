/**
 * Blanket Run - DynamoDB Table Definitions
 * This file defines the table schema and helper functions for table operations.
 */

import {
  AttributeValue,
  TransactWriteItem
} from '@aws-sdk/client-dynamodb';
import { InventoryLot, ShelterNeed, ClaimRecord, ActiveReservation, InventoryEvent, UserRecord } from './models';
import { CONFIG } from './config';

// User record interface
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

// Table name constants
export const TABLE_NAMES = CONFIG.TABLES;

// Item type helpers
export function isItemType(value: string): value is 'BLANKET' | 'JACKET' {
  return value === 'BLANKET' || value === 'JACKET';
}

// Lot operations
export function formatLotId(): string {
  return `lot_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

// Need operations
export function formatNeedId(): string {
  return `need_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

// Claim operations
export function generateClaimId(userId: string, idempotencyKey: string): string {
  // claimId = "clm_" + first 32 hex chars of SHA256(userId + "CLAIM" + idempotencyKey)
  const crypto = require('crypto');
  const hash = crypto.createHash('sha256').update(`${userId}|CLAIM|${idempotencyKey}`).digest('hex');
  return `clm_${hash.substring(0, 32)}`;
}

// Request hash for idempotency
export function generateRequestHash(lotId: string, needId: string, quantity: number): string {
  const crypto = require('crypto');
  const canonical = JSON.stringify({ lotId, needId, quantity }, Object.keys({ lotId, needId, quantity }).sort());
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

// Active reservation sort key format
export function formatActiveResKey(reapAfterMs: number, claimId: string): string {
  // Fixed-width 13-digit timestamp + # + claimId
  return `${String(reapAfterMs).padStart(13, '0')}#${claimId}`;
}

// Inventory event ID format
export function formatEventId(type: string, claimId: string): string {
  return `${type}#${claimId}`;
}

// Calculate expiry timestamp (3 hours from now + 10 minute grace)
export function calculateExpiry(expiresAt: Date, graceMs: number = 10 * 60 * 1000): { expiresAt: string; expiresAtMs: number; reapAfterMs: number } {
  const expiry = new Date(expiresAt);
  const expiryMs = expiry.getTime();
  const reapAfterMs = expiryMs + graceMs;

  return {
    expiresAt: expiry.toISOString(),
    expiresAtMs: expiryMs,
    reapAfterMs,
  };
}

// Inventory lot invariant
export function checkLotInvariant(lot: InventoryLot): boolean {
  const sum = lot.availableQty + lot.reservedQty + lot.inTransitQty + lot.deliveredQty + lot.writtenOffQty;
  return sum === lot.totalQty
    && lot.availableQty >= 0
    && lot.reservedQty >= 0
    && lot.inTransitQty >= 0
    && lot.deliveredQty >= 0
    && lot.writtenOffQty >= 0;
}

// Need invariant
export function checkNeedInvariant(need: ShelterNeed): boolean {
  const committed = need.reservedQty + need.inTransitQty + need.deliveredQty;
  const calculatedRemaining = need.requiredQty - committed;
  return need.remainingQty === calculatedRemaining;
}