/**
 * Blanket Run - Seed Script
 * Creates idempotent reference data: users, collection points, shelters, lots, needs,
 * and a mathematically consistent sample reservation.
 *
 * Usage:
 *   npx tsx scripts/seed.ts --dry-run
 *   npx tsx scripts/seed.ts --organizer-sub <cognito-sub> --volunteer-sub <cognito-sub>
 *
 * Environment variables (optional, overridden by CLI flags):
 *   SEED_ORGANIZER_SUB, SEED_CP1_MANAGER_SUB, SEED_CP2_MANAGER_SUB,
 *   SEED_SHELTER1_COORD_SUB, SEED_SHELTER2_COORD_SUB, SEED_VOLUNTEER_SUB
 */

import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { CONFIG, getDynamoDBClientConfig } from '../services/api/src/config';
import {
  generateRequestHash,
  formatActiveResKey,
  formatEventId,
  calculateExpiry,
  checkLotInvariant,
  checkNeedInvariant,
} from '../services/api/src/tables';

export interface SeedOptions {
  dryRun?: boolean;
  includeTestUsers?: boolean;
  organizerSub?: string;
  cp1ManagerSub?: string;
  cp2ManagerSub?: string;
  shelter1CoordSub?: string;
  shelter2CoordSub?: string;
  volunteerSub?: string;
  docClient?: DynamoDBDocumentClient;
}

export interface SeedResult {
  dryRun: boolean;
  usersCreated: number;
  usersSkipped: number;
  collectionPointsCreated: number;
  collectionPointsSkipped: number;
  sheltersCreated: number;
  sheltersSkipped: number;
  lotsCreated: number;
  lotsSkipped: number;
  needsCreated: number;
  needsSkipped: number;
  claimsCreated: number;
  claimsSkipped: number;
  errors: string[];
}

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

function parseCliOptions(): SeedOptions {
  return {
    dryRun: process.argv.includes('--dry-run'),
    includeTestUsers: !process.argv.includes('--no-test-users'),
    organizerSub: getArgValue('--organizer-sub') || process.env.SEED_ORGANIZER_SUB,
    cp1ManagerSub: getArgValue('--cp1-sub') || process.env.SEED_CP1_MANAGER_SUB,
    cp2ManagerSub: getArgValue('--cp2-sub') || process.env.SEED_CP2_MANAGER_SUB,
    shelter1CoordSub: getArgValue('--shelter1-sub') || process.env.SEED_SHELTER1_COORD_SUB,
    shelter2CoordSub: getArgValue('--shelter2-sub') || process.env.SEED_SHELTER2_COORD_SUB,
    volunteerSub: getArgValue('--volunteer-sub') || process.env.SEED_VOLUNTEER_SUB,
  };
}

async function putIfNotExists(
  docClient: DynamoDBDocumentClient,
  tableName: string,
  item: Record<string, unknown>,
  conditionExpression: string,
  dryRun: boolean
): Promise<'created' | 'skipped'> {
  if (dryRun) {
    return 'created';
  }
  try {
    await docClient.send(new PutCommand({
      TableName: tableName,
      Item: item,
      ConditionExpression: conditionExpression,
    }));
    return 'created';
  } catch (error: any) {
    if (error?.name === 'ConditionalCheckFailedException') {
      return 'skipped';
    }
    throw error;
  }
}

export function buildSeedDataset(options: SeedOptions = {}) {
  const now = '2026-12-18T09:00:00.000Z';
  const organizerId = options.organizerSub || 'seed_test_organizer';
  const cp1ManagerId = options.cp1ManagerSub || 'seed_test_cp_mgr_1';
  const cp2ManagerId = options.cp2ManagerSub || 'seed_test_cp_mgr_2';
  const shelter1CoordId = options.shelter1CoordSub || 'seed_test_shelter_coord_1';
  const shelter2CoordId = options.shelter2CoordSub || 'seed_test_shelter_coord_2';
  const volunteerId = options.volunteerSub || 'seed_test_volunteer_1';

  const users: Array<Record<string, unknown>> = [
    {
      userId: organizerId,
      email: 'organizer@blanket-run.demo',
      name: 'Organizer User',
      role: 'ORGANIZER',
      isTestUser: !options.organizerSub,
      seedTag: 'blanket-run-seed',
      createdAt: now,
    },
    {
      userId: cp1ManagerId,
      email: 'cp1.manager@blanket-run.demo',
      name: 'CP1 Manager',
      role: 'CP_MANAGER',
      collectionPointIds: ['cp_north'],
      isTestUser: !options.cp1ManagerSub,
      seedTag: 'blanket-run-seed',
      createdAt: now,
    },
    {
      userId: cp2ManagerId,
      email: 'cp2.manager@blanket-run.demo',
      name: 'CP2 Manager',
      role: 'CP_MANAGER',
      collectionPointIds: ['cp_south'],
      isTestUser: !options.cp2ManagerSub,
      seedTag: 'blanket-run-seed',
      createdAt: now,
    },
    {
      userId: shelter1CoordId,
      email: 'north.shelter@blanket-run.demo',
      name: 'North Shelter Coordinator',
      role: 'SHELTER_COORDINATOR',
      shelterId: 'shelter_north',
      isTestUser: !options.shelter1CoordSub,
      seedTag: 'blanket-run-seed',
      createdAt: now,
    },
    {
      userId: shelter2CoordId,
      email: 'south.shelter@blanket-run.demo',
      name: 'South Shelter Coordinator',
      role: 'SHELTER_COORDINATOR',
      shelterId: 'shelter_south',
      isTestUser: !options.shelter2CoordSub,
      seedTag: 'blanket-run-seed',
      createdAt: now,
    },
    {
      userId: volunteerId,
      email: 'volunteer1@blanket-run.demo',
      name: 'Volunteer 1',
      role: 'VOLUNTEER',
      isTestUser: !options.volunteerSub,
      seedTag: 'blanket-run-seed',
      createdAt: now,
    },
  ];

  if (options.includeTestUsers !== false) {
    for (let i = 1; i <= 5; i++) {
      users.push({
        userId: `seed_test_volunteer_load_${i}`,
        email: `load.volunteer${i}@blanket-run.test`,
        name: `Test Load Volunteer ${i}`,
        role: 'VOLUNTEER',
        isTestUser: true,
        seedTag: 'blanket-run-seed',
        createdAt: now,
      });
    }
  }

  const collectionPoints = [
    {
      cpId: 'cp_north',
      name: 'North Community Center',
      address: '123 North Street, Mumbai',
      lat: 19.0760,
      lng: 72.8777,
      active: true,
      createdAt: now,
    },
    {
      cpId: 'cp_south',
      name: 'South Relief Hub',
      address: '456 South Avenue, Mumbai',
      lat: 19.0000,
      lng: 72.8500,
      active: true,
      createdAt: now,
    },
  ];

  const shelters = [
    {
      shelterId: 'shelter_north',
      name: 'North Shelter',
      address: '789 Shelter Road, Mumbai',
      lat: 19.1000,
      lng: 72.9000,
      active: true,
      createdAt: now,
    },
    {
      shelterId: 'shelter_south',
      name: 'South Shelter',
      address: '321 Shelter Lane, Mumbai',
      lat: 18.9500,
      lng: 72.8000,
      active: true,
      createdAt: now,
    },
  ];

  // Sample claim quantity = 3 on lot_001 -> need_001; all counters match exactly.
  const sampleClaimQty = 3;
  const sampleClaimId = 'clm_seed_001';
  const claimExpiry = calculateExpiry(new Date(Date.now() + 3 * 60 * 60 * 1000));

  const lots = [
    {
      lotId: 'lot_001',
      cpId: 'cp_north',
      itemType: 'BLANKET' as const,
      size: 'ADULT' as const,
      condition: 'GOOD' as const,
      totalQty: 40,
      availableQty: 40 - sampleClaimQty,
      reservedQty: sampleClaimQty,
      inTransitQty: 0,
      deliveredQty: 0,
      writtenOffQty: 0,
      createdBy: organizerId,
      createdAt: now,
    },
    {
      lotId: 'lot_002',
      cpId: 'cp_north',
      itemType: 'JACKET' as const,
      size: 'ADULT' as const,
      condition: 'GOOD' as const,
      totalQty: 20,
      availableQty: 20,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      writtenOffQty: 0,
      createdBy: organizerId,
      createdAt: now,
    },
    {
      lotId: 'lot_003',
      cpId: 'cp_south',
      itemType: 'BLANKET' as const,
      size: 'CHILD' as const,
      condition: 'FAIR' as const,
      totalQty: 30,
      availableQty: 30,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      writtenOffQty: 0,
      createdBy: organizerId,
      createdAt: now,
    },
    {
      lotId: 'lot_004',
      cpId: 'cp_south',
      itemType: 'JACKET' as const,
      size: 'CHILD' as const,
      condition: 'GOOD' as const,
      totalQty: 15,
      availableQty: 15,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      writtenOffQty: 0,
      createdBy: organizerId,
      createdAt: now,
    },
  ];

  const needs = [
    {
      needId: 'need_001',
      shelterId: 'shelter_north',
      itemType: 'BLANKET' as const,
      size: 'ADULT' as const,
      requiredQty: 25,
      remainingQty: 25 - sampleClaimQty,
      reservedQty: sampleClaimQty,
      inTransitQty: 0,
      deliveredQty: 0,
      priority: 1,
      status: 'OPEN' as const,
      version: 1,
      createdAt: now,
      updatedAt: now,
      byShelter: 'shelter_north',
      byShelterSK: `${now}#need_001`,
    },
    {
      needId: 'need_002',
      shelterId: 'shelter_north',
      itemType: 'JACKET' as const,
      size: 'ADULT' as const,
      requiredQty: 20,
      remainingQty: 20,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      priority: 2,
      status: 'OPEN' as const,
      version: 1,
      createdAt: now,
      updatedAt: now,
      byShelter: 'shelter_north',
      byShelterSK: `${now}#need_002`,
    },
    {
      needId: 'need_003',
      shelterId: 'shelter_south',
      itemType: 'BLANKET' as const,
      size: 'CHILD' as const,
      requiredQty: 35,
      remainingQty: 35,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      priority: 1,
      status: 'OPEN' as const,
      version: 1,
      createdAt: now,
      updatedAt: now,
      byShelter: 'shelter_south',
      byShelterSK: `${now}#need_003`,
    },
    {
      needId: 'need_004',
      shelterId: 'shelter_south',
      itemType: 'JACKET' as const,
      size: 'CHILD' as const,
      requiredQty: 10,
      remainingQty: 10,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      priority: 2,
      status: 'OPEN' as const,
      version: 1,
      createdAt: now,
      updatedAt: now,
      byShelter: 'shelter_south',
      byShelterSK: `${now}#need_004`,
    },
  ];

  const sampleClaim = {
    claimId: sampleClaimId,
    lotId: 'lot_001',
    cpId: 'cp_north',
    needId: 'need_001',
    shelterId: 'shelter_north',
    volunteerId,
    qty: sampleClaimQty,
    status: 'RESERVED' as const,
    expiresAt: claimExpiry.expiresAt,
    expiresAtMs: claimExpiry.expiresAtMs,
    requestHash: generateRequestHash('lot_001', 'need_001', sampleClaimQty),
    deliveredQty: 0,
    undeliveredQty: 0,
    transitionTimestamps: {
      reservedAt: now,
    },
    byVolunteer: volunteerId,
    byVolunteerSK: `${now}#${sampleClaimId}`,
    byNeed: 'need_001',
    byNeedSK: `${now}#${sampleClaimId}`,
  };

  const activeReservation = {
    lotId: 'lot_001',
    reapAfterClaim: formatActiveResKey(claimExpiry.reapAfterMs, sampleClaimId),
    reapAfterMs: claimExpiry.reapAfterMs,
    claimId: sampleClaimId,
    qty: sampleClaimQty,
    needId: 'need_001',
    expiresAt: claimExpiry.expiresAt,
  };

  const inventoryEvents = [
    ...lots.map((lot) => ({
      lotId: lot.lotId,
      eventId: formatEventId('CORRECTION', `INIT_${lot.lotId}`),
      type: 'CORRECTION' as const,
      actorId: organizerId,
      createdAt: now,
      reason: 'Initial stock recorded',
      availableChange: lot.totalQty,
      totalQty: lot.totalQty,
    })),
    {
      lotId: 'lot_001',
      eventId: formatEventId('RESERVATION_CREATED', sampleClaimId),
      type: 'RESERVATION_CREATED' as const,
      actorId: volunteerId,
      createdAt: now,
      availableChange: -sampleClaimQty,
      reservedChange: sampleClaimQty,
      claimId: sampleClaimId,
    },
  ];

  // Validate all invariants before returning
  for (const lot of lots) {
    if (!checkLotInvariant(lot)) {
      throw new Error(`Lot invariant violated for ${lot.lotId}`);
    }
  }
  for (const need of needs) {
    if (!checkNeedInvariant(need as any)) {
      throw new Error(`Need invariant violated for ${need.needId}`);
    }
  }

  return {
    users,
    collectionPoints,
    shelters,
    lots,
    needs,
    sampleClaim,
    activeReservation,
    inventoryEvents,
  };
}

export async function seed(options: SeedOptions = {}): Promise<SeedResult> {
  const dryRun = Boolean(options.dryRun);
  const docClient =
    options.docClient ||
    DynamoDBDocumentClient.from(new DynamoDBClient(getDynamoDBClientConfig()));

  const result: SeedResult = {
    dryRun,
    usersCreated: 0,
    usersSkipped: 0,
    collectionPointsCreated: 0,
    collectionPointsSkipped: 0,
    sheltersCreated: 0,
    sheltersSkipped: 0,
    lotsCreated: 0,
    lotsSkipped: 0,
    needsCreated: 0,
    needsSkipped: 0,
    claimsCreated: 0,
    claimsSkipped: 0,
    errors: [],
  };

  const dataset = buildSeedDataset(options);

  if (dryRun) {
    console.log('[DRY RUN] All inventory and need invariants verified.');
    console.log(`[DRY RUN] Planned users: ${dataset.users.length}, CPs: ${dataset.collectionPoints.length}, Shelters: ${dataset.shelters.length}, Lots: ${dataset.lots.length}, Needs: ${dataset.needs.length}, Sample Claims: 1`);
  }

  for (const user of dataset.users) {
    try {
      const status = await putIfNotExists(
        docClient,
        CONFIG.TABLES.USERS,
        user,
        'attribute_not_exists(userId)',
        dryRun
      );
      if (status === 'created') result.usersCreated++;
      else result.usersSkipped++;
    } catch (e) {
      result.errors.push(`User ${user.userId}: ${e}`);
    }
  }

  for (const cp of dataset.collectionPoints) {
    try {
      const status = await putIfNotExists(
        docClient,
        CONFIG.TABLES.COLLECTION_POINTS,
        cp,
        'attribute_not_exists(cpId)',
        dryRun
      );
      if (status === 'created') result.collectionPointsCreated++;
      else result.collectionPointsSkipped++;
    } catch (e) {
      result.errors.push(`CollectionPoint ${cp.cpId}: ${e}`);
    }
  }

  for (const shelter of dataset.shelters) {
    try {
      const status = await putIfNotExists(
        docClient,
        CONFIG.TABLES.SHELTERS,
        shelter,
        'attribute_not_exists(shelterId)',
        dryRun
      );
      if (status === 'created') result.sheltersCreated++;
      else result.sheltersSkipped++;
    } catch (e) {
      result.errors.push(`Shelter ${shelter.shelterId}: ${e}`);
    }
  }

  for (const lot of dataset.lots) {
    try {
      const status = await putIfNotExists(
        docClient,
        CONFIG.TABLES.INVENTORY_LOTS,
        lot,
        'attribute_not_exists(lotId)',
        dryRun
      );
      if (status === 'created') result.lotsCreated++;
      else result.lotsSkipped++;
    } catch (e) {
      result.errors.push(`Lot ${lot.lotId}: ${e}`);
    }
  }

  for (const need of dataset.needs) {
    try {
      const status = await putIfNotExists(
        docClient,
        CONFIG.TABLES.SHELTER_NEEDS,
        need,
        'attribute_not_exists(needId)',
        dryRun
      );
      if (status === 'created') result.needsCreated++;
      else result.needsSkipped++;
    } catch (e) {
      result.errors.push(`Need ${need.needId}: ${e}`);
    }
  }

  try {
    const claimStatus = await putIfNotExists(
      docClient,
      CONFIG.TABLES.CLAIMS,
      dataset.sampleClaim,
      'attribute_not_exists(claimId)',
      dryRun
    );
    if (claimStatus === 'created') {
      result.claimsCreated++;
      await putIfNotExists(
        docClient,
        CONFIG.TABLES.ACTIVE_RESERVATIONS,
        dataset.activeReservation,
        'attribute_not_exists(lotId) AND attribute_not_exists(reapAfterClaim)',
        dryRun
      );
    } else {
      result.claimsSkipped++;
    }

    for (const evt of dataset.inventoryEvents) {
      await putIfNotExists(
        docClient,
        CONFIG.TABLES.INVENTORY_EVENTS,
        evt,
        'attribute_not_exists(lotId) AND attribute_not_exists(eventId)',
        dryRun
      );
    }
  } catch (e) {
    result.errors.push(`Sample claim/events: ${e}`);
  }

  return result;
}

if (require.main === module) {
  const options = parseCliOptions();
  seed(options)
    .then((result) => {
      console.log('\n=== Seed Results ===');
      console.log('Dry run:', result.dryRun);
      console.log(`Users: ${result.usersCreated} created, ${result.usersSkipped} skipped`);
      console.log(`Collection points: ${result.collectionPointsCreated} created, ${result.collectionPointsSkipped} skipped`);
      console.log(`Shelters: ${result.sheltersCreated} created, ${result.sheltersSkipped} skipped`);
      console.log(`Lots: ${result.lotsCreated} created, ${result.lotsSkipped} skipped`);
      console.log(`Needs: ${result.needsCreated} created, ${result.needsSkipped} skipped`);
      console.log(`Claims: ${result.claimsCreated} created, ${result.claimsSkipped} skipped`);
      if (result.errors.length > 0) {
        console.error('Errors:', result.errors);
      }
      process.exit(result.errors.length > 0 ? 1 : 0);
    })
    .catch((error) => {
      console.error('Seed failed:', error);
      process.exit(1);
    });
}
