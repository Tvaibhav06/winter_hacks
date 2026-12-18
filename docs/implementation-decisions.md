# Implementation Decisions

This document records implementation decisions made during the Blanket Run development.

## Infrastructure Decisions

### M0 - Infrastructure Spike

**Decision: CDK for Backend, Amplify Hosting for Frontend**

After evaluating Amplify Gen 2 integration complexity, we proceed with:
- **Backend**: AWS CDK for defining DynamoDB tables, Lambda functions, API Gateway, EventBridge rules, and IAM roles
- **Frontend Hosting**: Amplify Hosting for its simplicity with React/Vite apps

**Rationale**: 
- Amplify Gen 2's HTTP API + Lambda integration requires complex custom resource handling for DynamoDB transactions
- CDK provides explicit control over transaction boundaries and IAM permissions
- Amplify Hosting can still host the React app separately

**Status**: CONFIRMED

## DynamoDB Design Decisions

### Table Structure
Using 8 separate tables instead of single-table design for:
- Easier debugging during hackathon
- Clear ownership of items
- Simpler transaction debugging
- Acceptable for expected dataset size (hundreds of records)

### Key Modeling

**ActiveReservations Sort Key**: `${reapAfterMs}#${claimId}` with zero-padded 13-digit timestamp
- Enables efficient range queries for per-lot expiry
- Sort key comparison handles threshold correctly

**Inventory Events**: Deterministic event IDs for idempotency
- Format: `${TYPE}#${claimId}` (e.g., `RSV#c123`)
- Allows replay checks and prevents duplicate events

### Consistency Strategy
- Stock decisions: Strongly consistent reads
- List views: Eventually consistent reads
- GSI lookups: Eventually consistent (acceptable for display)

## Claim Engine Design

### Idempotency
Using **claimId as durable idempotency record** instead of DynamoDB ClientRequestToken:
- Client generates UUID per action
- claimId derived from `SHA256(userId + "CLAIM" + idempotencyKey)`
- Same key + same payload = 200 with existing claim
- Same key + different payload = 409 IDEMPOTENCY_KEY_REUSED

### Transaction Design
Five-item transaction for claim creation:
1. Update lot (availableQty -= q, reservedQty += q)
2. Update need (remainingQty -= q, reservedQty += q)
3. Put claim
4. Put active reservation
5. Put inventory event

All conditions evaluated server-side.

### Retry Strategy
Bounded exponential backoff:
- Max 8 attempts
- Delay: `min(400ms, 25ms × 2^attempt)`
- Full jitter applied
- Exhaustion returns 503 CONTENTION_RETRY_LATER, never falsely INSUFFICIENT_STOCK

## Expiry Design

### 10-Minute Grace Period
Claims become eligible for expiry at `expiresAt + 10 minutes` after the 3-hour hold.

### Dual Reaping Approach
1. Per-lot reap: On every claim attempt, expire due holds first
2. Scheduled sweep: EventBridge every minute, scans ActiveReservations

### Manual Expiry Release
DynamoDB TTL NOT used - we manage expiry through transactions to ensure:
- Claims can be reinstated by organizers if safe
- Stock is only restored once
- All related records are updated atomically

## Business Rule Decisions

### Over-Commitment
- Need `remainingQty` can be negative to indicate over-commitment
- Existing claims remain unchanged when need is reduced
- New claims blocked when remainingQty < 0
- Organizer must cancel uncollected claims explicitly

### Withdrawal
- Sets `status = WITHDRAWN`
- Blocks new claims
- Existing claims remain intact
- Organizer must resolve disposition

### Partial Delivery
- Volunteer reports delivered quantity
- Remainder stays in-transit under DISPOSITION_PENDING
- Organizer chooses RETURN_TO_LOT or WRITE_OFF
- Cannot close without resolving remainder

## Security Decisions

### JWT Handling
For development, we decode JWT locally without signature verification:
- Production deployment adds proper JWKS endpoint verification
- Cognito user pool sub used as primary user identifier

### Authorization
All operations check:
1. Token validity at API Gateway
2. User role via Users table
3. Resource ownership (cpId, shelterId)

### Privacy
- Phone numbers only visible to organizers
- Never exposed in list endpoints
- Only name/email in public responses

## Known Deviations

None from PRD confirmed architecture decisions. U1-U9 provisional defaults adopted.

## Pending Items

- U10-U12: AWS account quota/budget verification (environment-dependent)
- U7: Amplify Gen 3 alternative path (not selected per PRD guidance)