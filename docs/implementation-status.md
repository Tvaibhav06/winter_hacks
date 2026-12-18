# Implementation Status - Blanket Run

## Current Milestone: M0 (Infrastructure Spike) - IN PROGRESS

**Started**: December 18, 2026

### Completed Items ✓

- [x] Repository structure created
- [x] Shared types and enums defined
- [x] AWS SDK v3 installed
- [x] DynamoDB client configuration
- [x] Error handling infrastructure
- [x] Request validation utilities
- [x] Authentication middleware
- [x] Claim transaction service (5-item transaction) - COMPLETE
- [x] Claim handler implementation
- [x] Reaper Lambda complete with expiry transaction
- [x] CDK infrastructure stack
- [x] Frontend React project scaffold
- [x] All 4 role dashboards
- [x] Documentation: README, architecture, API, implementation decisions
- [x] Seed script
- [x] Concurrency test script

## P0 Requirements Status

### Core Backend

| Requirement | Status | File |
|-------------|--------|------|
| FR-001 Auth | IMPLEMENTED | `auth.ts`, `index.ts` |
| FR-002 User Roles | IMPLEMENTED | `models.ts`, `auth.ts` |
| FR-003 Reference Data | PARTIAL | CDK stack |
| FR-004 Create Lot | PARTIAL | `routes.ts` (POST only) |
| FR-005 Inventory Browse | PARTIAL | `routes.ts`, `InventoryBrowse.tsx` |
| FR-006 Create Need | PARTIAL | `routes.ts` (POST only) |
| FR-009 Create Claim | IMPLEMENTED | `routes.ts` - 5-item transaction |
| FR-010 Idempotency | IMPLEMENTED | `tables.ts`, `routes.ts` |
| FR-012 Cancel Claim | PARTIAL | Skeleton in `routes.ts` |
| FR-016 Expiry | IMPLEMENTED | `routes.ts`, `reaper/index.ts` |
| FR-017 Expiry Sweep | IMPLEMENTED | EventBridge rule + reaper |
| FR-019 Reinstate | NOT IMPLEMENTED | Endpoint exists |

### Frontend Dashboards

| Role | Dashboard | Status |
|------|-----------|--------|
| Volunteer | VolunteerHome, Claims, ClaimFlow | ✓ COMPLETE |
| CP Manager | CollectionPointDashboard | ✓ COMPLETE |
| Shelter Coordinator | ShelterDashboard | ✓ COMPLETE |
| Organizer | OrganizerDashboard | ✓ COMPLETE |

## AWS Deployment Required

**The infrastructure has NOT been deployed yet.**

### What needs to happen:

1. **AWS credentials configured locally**
2. **Run CDK deployment:**
   ```bash
   cd infra
   npm install
   cdk bootstrap  # First time only
   cdk deploy BlanketRunStack
   ```
3. **Configure environment:**
   - API Gateway URL from CDK output
   - Cognito User Pool ID
   - Cognito Client ID
4. **Seed data:**
   ```bash
   npx tsx scripts/seed.ts
   ```
5. **Run concurrency test:**
   ```bash
   npx tsx scripts/load-concurrency.ts
   ```

## Known Issues

1. Some API endpoints still return 501 (not implemented) - skeleton exists
2. Frontend uses mock data for some pages
3. No AWS deployment verified yet
4. Type checking needs to pass post-deployment

## Next Steps

1. User configures AWS credentials
2. Execute CDK deployment
3. Seed data
4. Run 20-vs-10 concurrency test
5. Verify all invariants pass