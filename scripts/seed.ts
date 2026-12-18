/**
 * Blanket Run - Seed Script
 * Creates initial reference data: organizers, collection points, shelters, lots, and needs.
 */

import { DynamoDBDocumentClient, PutCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { CONFIG, getDynamoDBClientConfig } from '../services/api/src/config';
import {
  generateClaimId,
  generateRequestHash,
  formatActiveResKey,
  formatEventId,
  calculateExpiry
} from '../services/api/src/tables';
import { v4 as uuidv4 } from 'uuid';

const client = new DynamoDBClient(getDynamoDBClientConfig());
const docClient = DynamoDBDocumentClient.from(client);

interface SeedResult {
  usersCreated: number;
  collectionPointsCreated: number;
  sheltersCreated: number;
  lotsCreated: number;
  needsCreated: number;
  errors: string[];
}

async function seed(): Promise<SeedResult> {
  const result: SeedResult = {
    usersCreated: 0,
    collectionPointsCreated: 0,
    sheltersCreated: 0,
    lotsCreated: 0,
    needsCreated: 0,
    errors: [],
  };

  const now = new Date().toISOString();
  const organizerId = 'org_seed_' + uuidv4().substring(0, 8);
  const cpManager1Id = 'cp_mgr_1_' + uuidv4().substring(0, 8);
  const cpManager2Id = 'cp_mgr_2_' + uuidv4().substring(0, 8);
  const shelterCoordinator1Id = 'shelter_coord_1_' + uuidv4().substring(0, 8);
  const shelterCoordinator2Id = 'shelter_coord_2_' + uuidv4().substring(0, 8);

  // 1. Create organizer
  try {
    await docClient.send(new PutCommand({
      TableName: CONFIG.TABLES.USERS,
      Item: {
        userId: organizerId,
        email: 'organizer@blanket-run.demo',
        name: 'Organizer User',
        role: 'ORGANIZER',
        createdAt: now,
      },
    }));
    result.usersCreated++;
    console.log('Created organizer:', organizerId);
  } catch (e) {
    result.errors.push(`Failed to create organizer: ${e}`);
  }

  // 2. Create collection point managers
  const cpManager1 = {
    userId: cpManager1Id,
    email: 'cp1.manager@blanket-run.demo',
    name: 'CP1 Manager',
    role: 'CP_MANAGER' as const,
    collectionPointIds: ['cp_north' as string],
    createdAt: now,
  };

  const cpManager2 = {
    userId: cpManager2Id,
    email: 'cp2.manager@blanket-run.demo',
    name: 'CP2 Manager',
    role: 'CP_MANAGER' as const,
    collectionPointIds: ['cp_south' as string],
    createdAt: now,
  };

  for (const manager of [cpManager1, cpManager2]) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.USERS,
        Item: manager,
      }));
      result.usersCreated++;
      console.log('Created CP manager:', manager.userId);
    } catch (e) {
      result.errors.push(`Failed to create CP manager: ${e}`);
    }
  }

  // 3. Create 20 load-test volunteers
  for (let i = 0; i < 20; i++) {
    const volunteerId = `volunteer_load_${i + 1}`;
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.USERS,
        Item: {
          userId: volunteerId,
          email: `volunteer${i + 1}@blanket-run.demo`,
          name: `Load Test Volunteer ${i + 1}`,
          role: 'VOLUNTEER',
          createdAt: now,
        },
      }));
      result.usersCreated++;
    } catch (e) {
      result.errors.push(`Failed to create volunteer ${i}: ${e}`);
    }
  }

  // 4. Create 5 regular volunteers
  for (let i = 0; i < 5; i++) {
    const volunteerId = `volunteer_${i + 1}`;
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.USERS,
        Item: {
          userId: volunteerId,
          email: `volunteer${i + 1}@example.com`,
          name: `Volunteer ${i + 1}`,
          role: 'VOLUNTEER',
          createdAt: now,
        },
      }));
      result.usersCreated++;
    } catch (e) {
      result.errors.push(`Failed to create volunteer ${i}: ${e}`);
    }
  }

  // 5. Create shelter coordinators
  const shelterCoord1 = {
    userId: shelterCoordinator1Id,
    email: 'north.shelter@blanket-run.demo',
    name: 'North Shelter Coordinator',
    role: 'SHELTER_COORDINATOR' as const,
    shelterId: 'shelter_north',
    createdAt: now,
  };

  const shelterCoord2 = {
    userId: shelterCoordinator2Id,
    email: 'south.shelter@blanket-run.demo',
    name: 'South Shelter Coordinator',
    role: 'SHELTER_COORDINATOR' as const,
    shelterId: 'shelter_south',
    createdAt: now,
  };

  for (const coord of [shelterCoord1, shelterCoord2]) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.USERS,
        Item: coord,
      }));
      result.usersCreated++;
      console.log('Created shelter coordinator:', coord.userId);
    } catch (e) {
      result.errors.push(`Failed to create shelter coordinator: ${e}`);
    }
  }

  // 6. Create collection points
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

  for (const cp of collectionPoints) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.COLLECTION_POINTS,
        Item: cp,
      }));
      result.collectionPointsCreated++;
      console.log('Created collection point:', cp.cpId);
    } catch (e) {
      result.errors.push(`Failed to create collection point: ${e}`);
    }
  }

  // 7. Create shelters
  const shelters = [
    {
      shelterId: 'shelter_north',
      name: 'North shelter',
      address: '789 Shelter Road, Mumbai',
      lat: 19.1000,
      lng: 72.9000,
      active: true,
      createdAt: now,
    },
    {
      shelterId: 'shelter_south',
      name: 'South shelter',
      address: '321 Shelter Lane, Mumbai',
      lat: 18.9500,
      lng: 72.8000,
      active: true,
      createdAt: now,
    },
  ];

  for (const shelter of shelters) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.SHELTERS,
        Item: shelter,
      }));
      result.sheltersCreated++;
      console.log('Created shelter:', shelter.shelterId);
    } catch (e) {
      result.errors.push(`Failed to create shelter: ${e}`);
    }
  }

  // 8. Create inventory lots (donations)
  const lots = [
    {
      lotId: 'lot_001',
      cpId: 'cp_north',
      itemType: 'BLANKET' as const,
      size: 'ADULT' as const,
      condition: 'GOOD' as const,
      totalQty: 40,
      availableQty: 25, // Some already reserved
      reservedQty: 15,
      inTransitQty: 0,
      deliveredQty: 0,
      writtenOffQty: 0,
      createdBy: organizerId,
      createdAt: now,
    },
    {
      lotId: 'lot_002',
      cpId: 'cp_north',
      itemType: 'JACKET',
      size: 'ADULT',
      condition: 'GOOD',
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
      itemType: 'BLANKET',
      size: 'CHILD',
      condition: 'FAIR',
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
      itemType: 'JACKET',
      size: 'CHILD',
      condition: 'GOOD',
      totalQty: 15,
      availableQty: 10, // Test partial availability
      reservedQty: 5,
      inTransitQty: 0,
      deliveredQty: 0,
      writtenOffQty: 0,
      createdBy: organizerId,
      createdAt: now,
    },
  ];

  for (const lot of lots) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.INVENTORY_LOTS,
        Item: lot,
      }));
      result.lotsCreated++;
      console.log('Created inventory lot:', lot.lotId);

      // Create inventory event for lot creation
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.INVENTORY_EVENTS,
        Item: {
          lotId: lot.lotId,
          eventId: formatEventId('CORRECTION', `INIT_${lot.lotId}`),
          type: 'CORRECTION',
          actorId: organizerId,
          createdAt: now,
          reason: 'Initial stock recorded',
          availableChange: lot.availableQty,
          totalQty: lot.totalQty,
        },
      }));
    } catch (e) {
      result.errors.push(`Failed to create lot ${lot.lotId}: ${e}`);
    }
  }

  // 9. Create shelter needs
  const needs = [
    {
      needId: 'need_001',
      shelterId: 'shelter_north',
      itemType: 'BLANKET' as const,
      size: 'ADULT',
      requiredQty: 25,
      remainingQty: 10, // Some already reserved (25 - 15 reserved)
      reservedQty: 15,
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
      size: 'ADULT',
      requiredQty: 20,
      remainingQty: 5,
      reservedQty: 10,
      inTransitQty: 0,
      deliveredQty: 5,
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
      size: 'CHILD',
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
      size: 'CHILD',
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
    // Needs for concurrency test (20 units available)
    {
      needId: 'need_concurrent',
      shelterId: 'shelter_north',
      itemType: 'JACKET' as const,
      size: 'ADULT',
      requiredQty: 25,
      remainingQty: 25,
      reservedQty: 0,
      inTransitQty: 0,
      deliveredQty: 0,
      priority: 1,
      status: 'OPEN' as const,
      version: 1,
      createdAt: now,
      updatedAt: now,
      byShelter: 'shelter_north',
      byShelterSK: `${now}#need_concurrent`,
    },
  ];

  for (const need of needs) {
    try {
      await docClient.send(new PutCommand({
        TableName: CONFIG.TABLES.SHELTER_NEEDS,
        Item: need,
      }));
      result.needsCreated++;
      console.log('Created shelter need:', need.needId);
    } catch (e) {
      result.errors.push(`Failed to create need ${need.needId}: ${e}`);
    }
  }

  // 10. Create a sample claim (for testing)
  const sampleClaimId = `clm_${uuidv4().substring(0, 32)}`;
  const claimExpiry = calculateExpiry(new Date(Date.now() + 3 * 60 * 60 * 1000));

  try {
    await docClient.send(new PutCommand({
      TableName: CONFIG.TABLES.CLAIMS,
      Item: {
        claimId: sampleClaimId,
        lotId: 'lot_001',
        cpId: 'cp_north',
        needId: 'need_001',
        shelterId: 'shelter_north',
        volunteerId: 'volunteer_1',
        qty: 3,
        status: 'RESERVED',
        expiresAt: claimExpiry.expiresAt,
        expiresAtMs: claimExpiry.expiresAtMs,
        requestHash: generateRequestHash('lot_001', 'need_001', 3),
        deliveredQty: 0,
        undeliveredQty: 3,
        transitionTimestamps: {
          reservedAt: now,
        },
        byVolunteer: 'volunteer_1',
        byVolunteerSK: `${now}#${sampleClaimId}`,
        byNeed: 'need_001',
        byNeedSK: `${now}#${sampleClaimId}`,
      },
    }));

    // Create active reservation
    await docClient.send(new PutCommand({
      TableName: CONFIG.TABLES.ACTIVE_RESERVATIONS,
      Item: {
        lotId: 'lot_001',
        reapAfterClaim: formatActiveResKey(claimExpiry.reapAfterMs, sampleClaimId),
        reapAfterMs: claimExpiry.reapAfterMs,
        claimId: sampleClaimId,
        qty: 3,
        needId: 'need_001',
        expiresAt: claimExpiry.expiresAt,
      },
    }));

    // Create inventory event
    await docClient.send(new PutCommand({
      TableName: CONFIG.TABLES.INVENTORY_EVENTS,
      Item: {
        lotId: 'lot_001',
        eventId: formatEventId('RESERVATION_CREATED', sampleClaimId),
        type: 'RESERVATION_CREATED',
        actorId: 'volunteer_1',
        createdAt: now,
        availableChange: -3,
        reservedChange: 3,
        claimId: sampleClaimId,
      },
    }));

    console.log('Created sample claim:', sampleClaimId);
  } catch (e) {
    result.errors.push(`Failed to create sample claim: ${e}`);
  }

  return result;
}

// Run seed
if (require.main === module) {
  seed()
    .then(result => {
      console.log('\n=== Seed Results ===');
      console.log('Users created:', result.usersCreated);
      console.log('Collection points created:', result.collectionPointsCreated);
      console.log('Shelters created:', result.sheltersCreated);
      console.log('Lots created:', result.lotsCreated);
      console.log('Needs created:', result.needsCreated);
      if (result.errors.length > 0) {
        console.log('\nErrors:', result.errors);
      }
      console.log('\nSeed completed successfully!');
      process.exit(result.errors.length > 0 ? 1 : 0);
    })
    .catch(error => {
      console.error('Seed failed:', error);
      process.exit(1);
    });
}

export { seed };