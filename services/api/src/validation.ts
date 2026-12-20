/**
 * Blanket Run - Request Validation
 */

import { validationError } from './errors';
import { InventoryItemType, ItemSize, ItemCondition } from '@blanket-run/shared';

export function validateUUID(value: string, fieldName: string): void {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(value)) {
    throw validationError(`Invalid ${fieldName}: must be a valid UUID`);
  }
}

export function validatePositiveInteger(value: number, fieldName: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw validationError(`${fieldName} must be a positive integer`);
  }
}

export function validateOptionalPositiveInteger(value: number | undefined, fieldName: string): void {
  if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
    throw validationError(`${fieldName} must be a non-negative integer`);
  }
}

export function validateItemType(value: string): asserts value is InventoryItemType {
  if (value !== 'BLANKET' && value !== 'JACKET') {
    throw validationError('itemType must be BLANKET or JACKET');
  }
}

export function validateSize(value: string | undefined): asserts value is ItemSize | undefined {
  if (value !== undefined && value !== 'ADULT' && value !== 'CHILD') {
    throw validationError('size must be ADULT or CHILD');
  }
}

export function validateCondition(value: string): asserts value is ItemCondition {
  const validConditions: ItemCondition[] = ['NEW', 'GOOD', 'FAIR', 'DAMAGED'];
  if (!validConditions.includes(value as ItemCondition)) {
    throw validationError(`condition must be one of: ${validConditions.join(', ')}`);
  }
}

export function validateClaimRequest(body: any): void {
  if (!body || typeof body !== 'object') {
    throw validationError('Request body is required');
  }

  if (!body.lotId || typeof body.lotId !== 'string') {
    throw validationError('lotId is required and must be a string');
  }

  if (!body.needId || typeof body.needId !== 'string') {
    throw validationError('needId is required and must be a string');
  }

  if (typeof body.quantity !== 'number') {
    throw validationError('quantity is required and must be a number');
  }

  validatePositiveInteger(body.quantity, 'quantity');
}

export function validateInventoryLotRequest(body: any): void {
  if (!body || typeof body !== 'object') {
    throw validationError('Request body is required');
  }

  if (!body.cpId || typeof body.cpId !== 'string') {
    throw validationError('cpId is required and must be a string');
  }

  if (!body.itemType) {
    throw validationError('itemType is required');
  }
  validateItemType(body.itemType);

  if (body.size) {
    validateSize(body.size);
  }

  if (!body.condition) {
    throw validationError('condition is required');
  }
  validateCondition(body.condition);

  if (typeof body.totalQty !== 'number') {
    throw validationError('totalQty is required and must be a number');
  }
  validatePositiveInteger(body.totalQty, 'totalQty');
}

export function validateNeedRequest(body: any): void {
  if (!body || typeof body !== 'object') {
    throw validationError('Request body is required');
  }

  if (!body.itemType) {
    throw validationError('itemType is required');
  }
  validateItemType(body.itemType);

  if (body.size) {
    validateSize(body.size);
  }

  if (typeof body.requiredQty !== 'number') {
    throw validationError('requiredQty is required and must be a number');
  }
  validatePositiveInteger(body.requiredQty, 'requiredQty');

  if (body.priority !== undefined && typeof body.priority !== 'number') {
    throw validationError('priority must be a number');
  }

  if (body.deadline !== undefined && typeof body.deadline !== 'string') {
    throw validationError('deadline must be a string if provided');
  }
}

export function validateNeedEdit(body: any): void {
  if (!body || typeof body !== 'object') {
    throw validationError('Request body is required');
  }

  if (typeof body.version !== 'number') {
    throw validationError('version is required and must be a number');
  }

  if (body.requiredQty !== undefined) {
    validatePositiveInteger(body.requiredQty, 'requiredQty');
  }

  if (body.priority !== undefined && typeof body.priority !== 'number') {
    throw validationError('priority must be a number');
  }

  if (body.deadline !== undefined) {
    if (typeof body.deadline !== 'string') {
      throw validationError('deadline must be a string if provided');
    }
    if (body.deadline === '') {
      delete body.deadline;  // Allow clearing deadline
    }
  }
}

export function validateIdempotencyKey(key: string): void {
  try {
    validateUUID(key, 'Idempotency-Key');
  } catch (e) {
    throw validationError('Idempotency-Key must be a valid UUID');
  }
}