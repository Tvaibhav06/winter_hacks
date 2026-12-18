# Blanket Run

> A volunteer coordination system for reliable winter-donation inventory, pickup claims and shelter deliveries.

[![Built with AWS CDK](https://img.shields.io/badge/AWS-CDK-blue)](https://aws.amazon.com/cdk/)
[![React](https://img.shields.io/badge/React-18-blue)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org/)

## Overview

Blanket Run is a mobile-first web application that helps volunteer organizations coordinate donated blankets and jackets from multiple collection points to multiple shelters. The system ensures inventory correctness under concurrent activity - no overselling, duplicate deductions, or negative inventory buckets.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Blanket Run System                       │
├─────────────────────────────────────────────────────────────────┤
│  React Frontend (Vite + Tailwind CSS) → Hosted on Amplify     │
│                                                                 │
│  API Gateway HTTP API (JWT Authorizer) → Lambda Router          │
│        ↓              ↓                    ↓                     │
│  Cognito     DynamoDB (8 tables)    EventBridge Reaper         │
│  Users       Claims, Inventory      1-min expiry sweep         │
│  Auth        Needs, Lots            Scheduled Lambda           │
│               ActiveReservations                                 │
│               InventoryEvents                                    │
└─────────────────────────────────────────────────────────────────┘
```

## AWS Resources

| Resource | Purpose |
|----------|---------|
| **Amazon Cognito** | User authentication, JWT issuance |
| **API Gateway HTTP API** | Public HTTPS endpoint with JWT validation |
| **AWS Lambda (Router)** | Request routing, business logic, transactions |
| **AWS Lambda (Reaper)** | Scheduled expiry sweep (every minute) |
| **Amazon DynamoDB** | 8 tables with on-demand billing |
| **Amazon EventBridge** | Triggers reaper Lambda on schedule |
| **Amplify Hosting** | Frontend static file hosting |

## Repository Structure

```
blanket-run/
├── apps/
│   └── web/                   # React + TypeScript + Vite frontend
├── packages/
│   └── shared/                # Shared DTOs, types, validation
├── infra/
│   ├── lib/                   # CDK stack definition
│   └── bin/                   # CDK app entry point
├── services/
│   ├── api/                   # Lambda API router handlers
│   │   ├── src/               # TypeScript handlers
│   │   └── src/claimService.ts # Core claim transaction engine
│   └── reaper/                # Expiry Lambda
├── scripts/
│   ├── seed.ts                # Bootstrap data creator
│   └── load-concurrency.ts    # 20vs10 concurrency test
├── tests/
│   ├── unit/                  # Unit tests
│   ├── integration/           # Integration tests
│   └── concurrency/           # Concurrency tests
├── docs/
│   ├── architecture.md        # System architecture
│   ├── api.md                 # API contract
│   └── implementation-status.md
├── .env.example               # Environment variable template
└── README.md
```

## Prerequisites

1. **Node.js 18+** (`node --version`)
2. **AWS CLI** configured with credentials (`aws sts get-caller-identity`)
3. **AWS CDK** (`npm install -g aws-cdk`)
4. **Git** (for version control)

## Quick Start (Local Development)

### 1. Install Dependencies

```bash
npm install
cd apps/web && npm install
cd ../../infra && npm install
cd ../services/api && npm install
cd ../reaper && npm install
```

### 2. Configure Environment

```bash
# Copy example and fill in values
cp .env.example .env.local

# Required values for local DynamoDB
DYNAMODB_ENDPOINT=http://localhost:8000  # Optional: for local Dynamodb
```

### 3. Run Local Frontend

```bash
cd apps/web
npm run dev
```

The app will be available at `http://localhost:3000`.

### 4. Run Local DynamoDB (Optional for Testing)

```bash
# Install DynamoDB Local
docker run -p 8000:8000 amazon/dynamodb-local

# Create tables locally
cd ../../infra
# Use CDK with local endpoint or run setup script
```

## Deployment

### Configure AWS Credentials

```bash
aws configure
# Verify
aws sts get-caller-identity
```

### Deploy Infrastructure

```bash
cd infra
cdk bootstrap  # First time only
cdk deploy BlanketRunStack
```

This creates:
- 8 DynamoDB tables
- Cognito User Pool
- API Gateway HTTP API
- Lambda functions
- EventBridge rule

### Deploy Frontend

```bash
cd ../apps/web
npm run build
# Host on Amplify or any static hosting
```

### Seed Data

```bash
cd ../infra
npx tsx ../scripts/seed.ts
```

## Testing

### Run Concurrency Test (Release Blocker)

```bash
cd scripts
npx tsx load-concurrency.ts
```

**Expected Output:**
```
Successful claims: 10
Insufficient stock: 10
Available qty = 0 ✓
Reserved qty = 10 ✓
No negative counters ✓
```

### Run All Tests

```bash
# Unit tests
npm run test

# Integration tests
cd tests/integration && npm run test

# Concurrency test
cd ../scripts && npx tsx load-concurrency.ts
```

## API Endpoints

All endpoints require a valid Cognito JWT in the `Authorization` header.

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | /api/v1/me | Current user profile | Authenticated |
| POST | /api/v1/claims | Create claim with idempotency key | Volunteer |
| GET | /api/v1/claims/mine | List my claims | Volunteer |
| POST | /api/v1/claims/{claimId}/collect | Mark collected | Claimant |
| POST | /api/v1/claims/{claimId}/delivery-report | Report delivery | Claimant |
| POST | /api/v1/claims/{claimId}/cancel | Cancel reservation | Claimant/Organizer |
| POST | /api/v1/claims/{claimId}/disposition | Return/write off | Organizer |

See `docs/api.md` for full API contract.

## Core Business Rules

### Inventory Invariants

```
totalQty = availableQty + reservedQty + inTransitQty + deliveredQty + writtenOffQty
```

### Claim Lifecycle

```
(no claim) → RESERVED → COLLECTED → DELIVERED
                     ↓
                  CANCELLED/EXPIRED
```

### Reservation Timing

- Hold duration: 3 hours
- Grace period: 10 minutes before expiry
- Expiry handled by Lambda + scheduled reaper

## Known Limitations

- No SMS/email notifications
- No photo proof of delivery
- No route optimization
- No multi-volunteer claims
- Single organization only (no multi-tenant)

## Development Notes

### Idempotency

All mutation operations support idempotency keys via the `Idempotency-Key` header. The `claimId` is deterministically derived from `userId + "CLAIM" + idempotencyKey`.

### Concurrency Protection

The 20-vs-10 concurrency test validates that DynamoDB transactions correctly protect against race conditions. The claim engine uses:

1. Strongly consistent reads for stock verification
2. Conditional writes with transaction conditions
3. Bounded exponential backoff with jitter

### AWS Region

All resources are deployed to `ap-south-1` (Mumbai) as per PRD requirements.

## Contributing

1. Read the PRD (`docs/Blanket_Run_PRD_v0.9.md`)
2. Check implementation decisions (`docs/implementation-decisions.md`)
3. Update implementation status (`docs/implementation-status.md`)
4. Follow the established patterns for new features

## License

MIT - This is a hackathon project for Winter Hacks by WeMakeDevs.

---

**Team**: Built by 3 developers over a 4-day hackathon (Dec 17-20, 2026 IST)

**AI Tools Used**: Claude Code