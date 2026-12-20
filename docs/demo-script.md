# Demo Script - Blanket Run

**Live App URL:** https://blanket-run-frontend-klvnvz.amplify.app  
**Demo Volunteer Credentials:** `volunteer1@blanket-run.demo` / `12345678` (or click **Fill Demo Credentials** on `/signin`, or sign up via **Create Account** — `VOLUNTEER` profile is auto-provisioned on first login).

## Three-Minute Video Storyboard

| Time | Action | Demonstrates |
|------|--------|--------------|
| 0:00-0:15 | Show project structure and AWS Console | Real infrastructure deployed |
| 0:15-0:40 | Organizer creates collection point and lot via API | Inventory management |
| 0:40-1:00 | Shelter coordinator creates need | End-to-end workflow connection |
| 1:00-1:35 | **Critical**: Run 20 parallel claims against 10-unit lot | Atomicity and concurrency protection |
| 1:35-2:05 | Show DynamoDB table data and CloudWatch logs | Real AWS services used |
| 2:05-2:35 | Reduce need (show over-commitment); progress claim through collection/delivery | Full lifecycle |
| 2:35-3:00 | Architecture diagram + repo URL | Implementation transparency |

## Setup Commands

### Deploy CDK Stack
```bash
cd infra
cdk deploy BlanketRunStack
```

### Seed Data
```bash
npx tsx scripts/seed.ts
```

### Run Concurrency Test
```bash
npx tsx scripts/load-concurrency.ts
```

## Expected Video Output

1. **AWS Console Screenshots**:
   - DynamoDB tables (Users, InventoryLots, Claims, etc.)
   - Lambda functions (api-handler, reaper)
   - API Gateway endpoint

2. **Postman/Insomnia**:
   - Successful claim transaction (201 Created)
   - Insufficient stock response (409)

3. **Terminal**:
   - Concurrency test output showing:
     - 10 successes, 10 failures
     - Final state: available=0, reserved=10
     - Invariant pass

## Demo Data

### Collection Points
- North Collection Center (19.0760, 72.8777)
- South Relief Hub (19.0000, 72.8500)

### Shelters
- North Shelter (19.1000, 72.9000)
- South Shelter (18.9500, 72.8000)

### Test Users
| Email | Role | Provisioning |
|-------|------|--------------|
| `volunteer1@blanket-run.demo` (`12345678`) | `VOLUNTEER` | Pre-created demo Cognito user (auto-provisioned in `Users` table on first `/api/v1/me` call) |
| `organizer@blanket-run.demo` | `ORGANIZER` | Seeded via `scripts/seed.ts --organizer-sub <cognito-sub>` |
| `cp1.manager@blanket-run.demo` | `CP_MANAGER` | Seeded via `scripts/seed.ts --cp1-sub <cognito-sub>` |

## Key Points to Emphasize

1. **Real AWS Usage**: DynamoDB tables, Lambda, API Gateway, Cognito
2. **Concurrency Test**: Proves atomic claim protection
3. **No Fake Data**: All transactions visible in AWS console
4. **Mobile-First UI**: Responsive design works on phones
5. **Role-Based Access**: Different interfaces for different roles

## Recording Tips

- Use OBS Studio or similar
- Record at 1080p
- Show browser + AWS console side by side
- Narrate key actions as you perform them
- Include a brief intro (problem statement)