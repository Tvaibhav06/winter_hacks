# Blanket Run - System Architecture

## Overview

Blanket Run is a mobile-first volunteer coordination system built on AWS with explicit focus on inventory correctness under concurrent activity. The architecture follows the principle that every stock-changing operation is validated and committed atomically.

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Front-End (React SPA)                        │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐     │
│  │  VolunteerHome  │  │ InventoryBrowse │  │   ClaimFlow     │     │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘     │
│           │                    │                     │               │
│           ▼                    ▼                     ▼               │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │                     Cognito Authentication                     │
│  │                (JWT issued to browser session)                 │
│  └───────────────────────────────────────────────────────────────┘ │
│                               │                                     │
│                               ▼                                     │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │                   API Gateway HTTP API                        │
│  │              - JWT validation                                   │
│  │              - CORS handling                                   │
│  │              - Request routing                                 │
│  └───────────────────────────────────────────────────────────────┘ │
│                               │                                     │
│                               ▼                                     │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │                      API Lambda Router                         │
│  │  - Request validation                                         │
│  │  - User authorization (load Users from DynamoDB)              │
│  │  - Route dispatch to handlers                                 │
│  │  - Transaction execution (DynamoDB TransactWriteItems)        │
│  │  - Error mapping and response formatting                     │
│  └───────────────────────────────────────────────────────────────┘ │
│                               │                                     │
│              ┌────────────────┼────────────────┐                     │
│              ▼                ▼                ▼                     │
│  ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐     │
│  │   DynamoDB      │ │   DynamoDB      │ │   DynamoDB      │     │
│  │   (8 Tables)    │ │   (GSIs)        │ │   (Transactions)│     │
│  └─────────────────┘ └─────────────────┘ └─────────────────┘     │
│                                                                     │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │                   EventBridge Scheduler                         │
│  │  - Every minute: invoke Reaper Lambda                          │
│  └───────────────────────────────────────────────────────────────┘ │
│                               │                                     │
│                               ▼                                     │
│  ┌─────────────────┐                                               │
│  │ Reaper Lambda   │                                               │
│  │  - Scan ActiveReservations                                │
│  │  - Find expired holds (reapAfterMs <= now)              │
│  │  - Transactionally expire claims                             │
│  └─────────────────┘                                              │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## AWS Components

### 1. Amazon Cognito
- **User Pool**: Handles sign-up, sign-in, password management
- **JWT Issuance**: Tokens validated at API Gateway
- **Identity**: Cognito `sub` is the authoritative user identifier

### 2. API Gateway HTTP API
- **JWT Authorizer**: Validates Cognito tokens
- **CORS**: Configured for frontend origin
- **Routing**: `/api/v1/*` paths to Lambda router

### 3. Lambda API Router (TypeScript)
- **Single Router Function**: Dispatches based on path/method
- **Authorization**: Loads Users table on each request
- **Transactions**: DynamoDB TransactWriteItems for atomicity
- **Error Handling**: Maps errors to HTTP status codes

### 4. Lambda Reaper (TypeScript)
- **Scheduled Invocation**: EventBridge rule every minute
- **Scan Strategy**: Paginates ActiveReservations table
- **Transaction Expiry**: Atomic status change + stock restoration

### 5. DynamoDB - 8 Tables

| Table | PK | Purpose |
|-------|-----|---------|
| Users | userId | Cognito sub, role, ownership |
| CollectionPoints | cpId | Physical collection locations |
| Shelters | shelterId | Shelter destinations |
| InventoryLots | lotId | Donation inventory tracking |
| ShelterNeeds | needId | Shelter requirements |
| Claims | claimId | Reservation records |
| ActiveReservations | lotId + reapAfterClaim | Expiry tracking |
| InventoryEvents | lotId + eventId | Audit trail |

**Indexes**:
- `byShelter` GSI on ShelterNeeds
- `byVolunteer` GSI on Claims
- `byNeed` GSI on Claims

### 6. Amazon EventBridge
- **Schedule Rule**: `rate(1 minute)` → Reaper Lambda
- **Purpose**: Automatic claim expiry

### 7. CloudWatch
- **Structured Logs**: JSON with requestId, actorId, operation
- **Metrics**: Transaction conflicts, API errors
- **Alarms**: Error rate monitoring

## Data Flow: Claim Creation

The five-item transaction ensures atomic stock changes:

```
Volunteer → API Gateway → Lambda → DynamoDB Transaction
  │           │            │             │
  │           │            │            1. Update lot: availableQty -= q
  │           │            │            2. Update need: remainingQty -= q
  │           │            │            3. Put claim: CLAIM[claimId]
  │           │            │            4. Put reservation: ACTIVE_RESERVATIONS
  │           │            │            5. Put event: INVENTORY_EVENTS
  │           │            │             │
  │           │            │    All 5 succeed or all fail
  │           │            │             │
  │           │            └─────────────── Verify invariants
  │           │
  │           └──────────────────────────── Validate JWT, role, ownership
  │
  └─────────────────────────────────────────── Load User, check permissions
```

## Inventory Accounting

### Lot Bucket Invariant
```
totalQty = availableQty + reservedQty + inTransitQty + deliveredQty + writtenOffQty
```
Every unit is in exactly one bucket at all times.

### Need Accounting
```
committedQty = reservedQty + inTransitQty + deliveredQty
remainingQty = requiredQty - committedQty
overCommittedQty = max(0, committedQty - requiredQty)
```

`remainingQty` can be negative to indicate over-commitment, blocking new claims.

## Claim State Machine

```
          ┌─────────┐
          │ (none)  │
          └────┬────┘
               │ Create claim
               ▼
          ┌───────────┐
          │ RESERVED  │◄─────┐
          └────┬──┬───┘      │
               │  │  │       │
               │  │  │ Collect│
            Cancel  │       │
               │     │      │
               ▼     ▼      │
          ┌───────────┐      │
          │ EXPIRED   │──────┘
          └────┬──────┘
               │
        Organizer Reinstate
               │
               ▼
          ┌───────────┐
          │ COLLECTED │
          └────┬──┬───┘
               │  │
               │  │ Full delivery
               │  │ Partial/zero
               │  ▼
               │ ┌─────────────┐
               │ │DISPOSITION_ │
               │ │   PENDING   │
               │ └──────┬──────┘
               │        │
               │  Return/WRITE_OFF
               │        │
               ▼        ▼
          ┌───────────┐┌──────────────┐
          │DELIVERED  ││PARTIALLY_    │
          └───────────┘│DELIVERED     │
                       │FAILED        │
                       └──────────────┘
```

## Concurrency Protection

### Key Mechanisms

1. **DynamoDB Transactions**: All-or-nothing guarantee
2. **Strongly Consistent Reads**: For stock verification
3. **Conditional Writes**: Prevent race conditions
4. **Idempotency Keys**: Prevent duplicate claims

### Retry Strategy

- Max 8 attempts
- Exponential backoff with jitter
- 3-second total budget
- 503 CONTENTION_RETRY_LATER on exhaustion

## Design Decisions

### Why 8 Separate Tables?
- Easier debugging during hackathon
- Clear ownership of items
- Simpler transaction debugging
- Acceptable for expected dataset size (~100s records)

### Why Not DynamoDB TTL?
- Need to support organizer reinstatement
- Must maintain audit trail
- Transactions require coordinated updates

### Why EventBridge Instead of Step Functions?
- Simpler for hackathon scope
- One-minute granularity sufficient
- No additional state management needed

## Security Controls

- JWT at API Gateway boundary
- Role-based access control in Lambda
- Resource ownership verification
- Least-privilege IAM roles
- No credentials in client code

## Scaling Considerations

Current design handles ~50 concurrent users with the concurrency test. To scale:

1. **Add more GSIs** for list screens
2. **Enable PITR** for point-in-time recovery
3. **Consider DAX** for read-heavy workloads
4. **Partition keys** for large datasets