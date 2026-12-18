# Agent Build Prompt — Blanket Run

You are the senior full-stack engineer and AWS solutions architect responsible for implementing **Blanket Run**. Work directly in the connected repository and produce a working, deployable application—not just a plan, mockup, architecture diagram or code snippets.

## 0. Source of truth and working rules

1. Find and read `Blanket_Run_PRD_v0.9.md` completely (it may be in the repository root or `docs/`). It is the canonical product and technical specification. Read the linked diagrams in `blanket_prd_assets/` if present.
2. Preserve the confirmed decisions and the provisional defaults in the PRD. Do not silently redesign the data model, claim lifecycle, transaction boundaries, role model or AWS architecture.
3. Items U1–U9 in the PRD are provisional implementation defaults. Use those defaults unless an actual technical blocker is found; document any proposed change and its reason before applying it. U10–U12 are facts the team must verify; do not invent them or block unrelated implementation on them.
4. If the repository already contains work, inspect it first. Preserve useful code and configuration; do not overwrite files blindly. If it is empty, initialize the project using the proposed monorepo layout.
5. Start by reporting: current repository state, a concise implementation plan, the first milestone, and any genuine blockers. Then proceed with implementation. Do not stop after producing a plan.
6. Make reasonable low-risk implementation choices without asking questions. Ask only when a decision materially changes product behavior, security, data correctness, cloud cost or the confirmed architecture.
7. Keep a decision log in `docs/implementation-decisions.md`, an implementation checklist in `docs/implementation-status.md`, and update them as work proceeds.
8. Keep code maintainable but hackathon-sized. Do not add services, abstractions, dependencies or features merely for appearance.

## 1. Project objective

Build a mobile-first web application for one generic volunteer organization coordinating donated blankets and jackets from multiple collection points to multiple shelters.

The core workflow is:

1. A collection-point manager or organizer records donated inventory as a lot.
2. A shelter coordinator creates a need.
3. A volunteer discovers compatible lots and needs, then reserves a quantity from one lot against one need.
4. The volunteer collects the reserved stock.
5. The volunteer reports a full, partial or zero delivery.
6. An organizer resolves any undelivered remainder by returning it to the lot or writing it off.

The system's defining requirement is **inventory correctness under concurrency**. Never allow overselling, duplicate deductions, negative inventory buckets, duplicate claims from retries, or silent reassignment of an existing claim when a shelter changes its need.

The workflow is a hypothetical generic scenario. Do not claim an actual NGO partnership or invent real-world impact metrics.

## 2. Fixed product scope

### Roles

Use exactly four primary application roles for the MVP; one primary role per user:

- `VOLUNTEER`: self-registers; browses inventory and needs; creates claims; manages own claims.
- `CP_MANAGER`: manages inventory lots only at assigned collection points.
- `SHELTER_COORDINATOR`: manages needs only for the assigned shelter and can inspect claims against those needs.
- `ORGANIZER`: manages reference data, assigns roles and ownership, views all records, cancels pre-collection claims, handles dispositions and safe expired-claim corrections.

Cognito authenticates users and issues JWTs. The `Users` DynamoDB table is the source of truth for application roles and ownership. Lambda must load the authenticated Cognito `sub` from API Gateway authorizer context, strongly read the corresponding user record, and enforce role and resource ownership on every protected operation. Never trust a client-supplied actor ID, role, `cpId`, `shelterId`, inventory counter or claim status.

New sign-ups default to `VOLUNTEER`. Users cannot self-promote. An organizer assigns elevated roles and their `collectionPointIds` or `shelterId`. The first organizer is created using a controlled bootstrap/seed procedure; no default password or AWS credential may be committed.

### Inventory units and matching

Inventory is stored as homogeneous lots. Each lot has:

- `lotId`, `cpId`, `itemType` (`BLANKET` or `JACKET`), `size` (`ADULT` or `CHILD`), `condition`, `totalQty`;
- `availableQty`, `reservedQty`, `inTransitQty`, `deliveredQty`, `writtenOffQty`;
- `createdBy`, `createdAt`, and active/reference metadata as needed.

The five buckets are mutually exclusive and must always satisfy:

```text
totalQty = availableQty + reservedQty + inTransitQty + deliveredQty + writtenOffQty
```

All bucket values must be non-negative integers. A lot's `itemType`, `size` and `cpId` are immutable after creation.

A shelter need has `needId`, `shelterId`, `itemType`, optional `size`, `requiredQty`, `remainingQty`, `reservedQty`, `inTransitQty`, `deliveredQty`, `priority`, optional `deadline`, `status` (`OPEN` or `WITHDRAWN`), `version` and timestamps. A need's `itemType`, `size` and `shelterId` are immutable.

The need accounting invariant is:

```text
committedQty = reservedQty + inTransitQty + deliveredQty
remainingQty = requiredQty - committedQty
overCommittedQty = max(0, committedQty - requiredQty)
```

`remainingQty` is a stored derived counter and is updated transactionally. It may become negative only when a shelter reduces its requirement below existing commitments; that is an over-committed need and blocks new claims. Never auto-shrink, cancel or redirect existing claims when a need changes.

Lot `itemType` must equal need `itemType`. If a need has a size, the lot size must match; if the need size is omitted, any size of the same item type is compatible. Claim quantity must be a positive integer and must fit both lot available stock and need remaining capacity at transaction time.

### Claim lifecycle

A claim links exactly one volunteer, one lot, one collection point, one shelter need and one shelter. It represents one pickup and delivery. One volunteer handles it end-to-end for the MVP.

Use these states and transitions:

```text
(no claim) -> RESERVED
RESERVED -> CANCELLED              claimant or organizer; before collection only
RESERVED -> EXPIRED                expiry processor only, when due
RESERVED -> COLLECTED              claimant; first successful transition wins
EXPIRED -> COLLECTED               organizer-only REINSTATE, if stock and need capacity are still available
COLLECTED -> DELIVERED             claimant; reported delivered quantity equals claim quantity
COLLECTED -> DISPOSITION_PENDING   claimant; partial or zero delivered quantity
DISPOSITION_PENDING -> PARTIALLY_DELIVERED   organizer resolves all remainder
DISPOSITION_PENDING -> FAILED                organizer resolves remainder when delivered quantity is zero
```

No cancellation after collection. Do not allow invalid transitions. State changes must condition on the currently stored expected state. A race between collection, cancellation and expiry must have exactly one winner; all losing operations return HTTP 409 with no counter changes.

Reservation duration is 3 hours from successful commit. Use the provisional 10-minute grace: a hold becomes eligible for expiry at `expiresAt + 10 minutes`. The UI shows the expiry time and an overdue warning after `expiresAt`. A hold may still be collected while it remains `RESERVED`; if the reaper wins first, collection fails and an organizer may use `REINSTATE` only if available lot stock and need capacity still exist. Never use DynamoDB TTL to release inventory.

For full delivery, move the whole claim quantity from in-transit to delivered and close as `DELIVERED`. For partial or zero delivery, move only the actually delivered quantity from in-transit to delivered; the undelivered remainder stays in-transit and committed while status is `DISPOSITION_PENDING`. An organizer must resolve all remainder using one of:

- `RETURN_TO_LOT`: move remaining units from lot in-transit to available and reduce need in-transit/increase need remaining;
- `WRITE_OFF`: move remaining units from lot in-transit to written-off and reduce need in-transit/increase need remaining.

After disposition, end as `PARTIALLY_DELIVERED` if any units were delivered, otherwise `FAILED`. Do not close a pending disposition while any remainder is unresolved. Redirecting to another need is P1 and is not part of the MVP.

### Need changes and over-commitment

A coordinator or organizer may edit required quantity, priority and deadline using optimistic version checking. Reject a stale version with HTTP 409 `VERSION_CONFLICT`. Do not reduce a need below `deliveredQty`. If the new quantity is below `reservedQty + inTransitQty + deliveredQty`, store negative `remainingQty`, show an over-commitment badge on the need, affected claims and organizer dashboard, and block new claims. Existing claims remain untouched. The organizer may cancel an uncollected claim or let it proceed; no automatic reassignment.

Withdrawing a need sets `status=WITHDRAWN`, blocks new claims, flags existing commitments for organizer review, and does not silently cancel active claims.

## 3. Required technology and AWS architecture

### Frontend

- React, TypeScript, Vite and Tailwind CSS.
- Mobile-first responsive single-page application.
- Host on AWS Amplify Hosting.
- Use Cognito sign-up/sign-in.
- Use REST API calls over HTTPS.
- Poll operational lists every 5–10 seconds while the page is active; stop/reduce polling when hidden or not needed.
- A stale UI is acceptable; a stale UI must never authorize a claim. The backend transaction is authoritative.
- Leaflet + OpenStreetMap for P1 map visualization. Haversine straight-line distance sorting is P0. If browser geolocation is denied, allow manual reference-point selection or an unsorted list. Always show OpenStreetMap attribution and respect the selected tile provider's usage policy; do not assume the public OSM tile endpoint is unlimited free production infrastructure.

### Backend and AWS

Preferred design:

- AWS Region: `ap-south-1` (Mumbai).
- Amazon Cognito User Pool: authentication and JWT issuance only.
- Amazon API Gateway HTTP API: HTTPS endpoint, CORS, Cognito-compatible JWT authorizer.
- AWS Lambda TypeScript API router: one route-dispatching Lambda for application APIs.
- AWS Lambda TypeScript reaper: separate scheduled expiry processor.
- Amazon DynamoDB: eight business tables below; on-demand billing is the default candidate.
- Amazon EventBridge: one-minute schedule invoking the reaper.
- Amazon CloudWatch: structured logs, one API Lambda error alarm and monitoring of transaction conflicts.
- Amplify Hosting for frontend.

Do not add AppSync, S3, SNS, SES, WebSockets, Step Functions, OpenSearch or other AWS services for the MVP unless the PRD requirement genuinely cannot be met otherwise and the change is documented first. There is no photo upload, outbound messaging or route optimization in the MVP.

### Infrastructure path gate

The PRD selects Amplify Gen 2 only as a candidate, with plain CDK + Amplify Hosting as fallback. Before building the whole backend, run a time-boxed 30-minute spike:

1. Confirm AWS account access, region and a budget alert.
2. Deploy a hello-world TypeScript Lambda behind API Gateway HTTP API with a Cognito JWT authorizer.
3. Prove a valid JWT succeeds and an invalid JWT is rejected.
4. Create one DynamoDB table and prove Lambda can write and read one item.
5. Verify the deploy path against current official AWS documentation and the versions in the repository.
6. If the complete path is not working within the time box, use CDK for backend resources and Amplify Hosting for the React app. Keep application handlers deployment-agnostic so this switch does not require rewriting business logic.

Do not claim Amplify Gen 3 is technically incapable of custom AWS integrations. The project decision is to avoid introducing an unnecessary data layer and validate the chosen API Gateway + Lambda + DynamoDB design quickly. Record the actual path selected in `docs/implementation-decisions.md`.

Use current compatible AWS SDK for JavaScript v3 packages. Verify API signatures and infrastructure constructs against current official AWS docs before deployment. Key reference docs:

- DynamoDB transactions: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html
- `TransactWriteItems`: https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_TransactWriteItems.html
- DynamoDB read consistency: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html
- HTTP API JWT authorizer: https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html
- Amplify docs: https://docs.amplify.aws/
- EventBridge schedules: https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-rule-schedule.html

## 4. DynamoDB model

Use multiple tables for the hackathon MVP, not a forced single-table design. Create the following eight tables in the same AWS account and Region so transactions can span them:

| Table | Primary key | Core attributes |
|---|---|---|
| `Users` | PK `userId` (Cognito `sub`) | `email`, `name`, optional `phone`, `role`, optional `shelterId`, `collectionPointIds[]`, `createdAt` |
| `CollectionPoints` | PK `cpId` | `name`, `address`, `lat`, `lng`, `active`, `createdAt` |
| `Shelters` | PK `shelterId` | `name`, `address`, `lat`, `lng`, `active`, `createdAt` |
| `InventoryLots` | PK `lotId` | immutable `cpId`, `itemType`, `size`, `condition`; all five counters; `totalQty`, `createdBy`, `createdAt` |
| `ShelterNeeds` | PK `needId` | immutable `shelterId`, `itemType`, `size`; `requiredQty`, `remainingQty`, `reservedQty`, `inTransitQty`, `deliveredQty`, `priority`, optional `deadline`, `status`, `version`, timestamps; GSI fields |
| `Claims` | PK `claimId` | `lotId`, `cpId`, `needId`, `shelterId`, `volunteerId`, `qty`, `status`, `expiresAt`, `expiresAtMs`, `requestHash`, `deliveredQty`, `undeliveredQty`, `disposition`, transition timestamps; GSI fields |
| `ActiveReservations` | PK `lotId`, SK `reapAfterClaim` | `reapAfterMs`, `claimId`, `qty`, `needId`, `expiresAt` |
| `InventoryEvents` | PK `lotId`, SK `eventId` | `type`, bucket deltas, optional `claimId`, `actorId`, `createdAt`, optional `reason` |

Required GSIs:

- `ShelterNeeds.byShelter`: PK `shelterId`, SK `createdAt#needId`.
- `Claims.byVolunteer`: PK `volunteerId`, SK `createdAt#claimId`.
- `Claims.byNeed`: PK `needId`, SK `createdAt#claimId`.

GSI reads are eventually consistent and must never be used for authoritative stock, claim or expiry decisions. Use strongly consistent `GetItem`/base-table `Query`/`Scan` where correctness requires it. Small scans for inventory browse, open needs and organizer queues are acceptable for the expected dataset (tens to a few hundred records); paginate all scans. Do not claim scans are scalable for large production workloads.

`ActiveReservations` uses a fixed-width 13-digit millisecond timestamp prefix and `#claimId` in the sort key, e.g. `1797599400000#clm_...`. It stores numeric `reapAfterMs` as an attribute for global scanning. For per-lot reap, query the **base table** with `ConsistentRead=true` and an upper sort-key bound that includes every claim at the threshold (e.g. a correctly padded `${thresholdMs}#\uffff` string). Do not use a GSI for this path. The reaper scans with pagination and processes only records with `reapAfterMs <= now`; for this small prototype this scan is acceptable. Confirm the exact sort-key comparison behavior in tests.

`InventoryEvents` is append-only: create an event with a deterministic key for the operation and `attribute_not_exists` condition. Do not update or delete historic events. For events sorted for display, query by lotId and sort in the application using `createdAt` (or preserve deterministic event ID and timestamp together).

## 5. Critical reservation algorithm

This is the highest priority backend feature. Implement it first and test it before building full dashboards.

### Request

`POST /api/v1/claims`

Headers:

```http
Authorization: Bearer <Cognito JWT>
Idempotency-Key: <UUID created once for this user action and reused on retry>
Content-Type: application/json
```

Body:

```json
{ "lotId": "lot_1001", "needId": "need_77", "quantity": 3 }
```

### Pre-validation

1. API Gateway validates JWT issuer/audience.
2. Lambda reads caller `sub` from authorizer context; strongly reads `Users`; require `VOLUNTEER`.
3. Validate Idempotency-Key as UUID and validate positive integer quantity.
4. Derive deterministic `claimId` from `userId`, operation name and idempotency key, using unambiguous canonical encoding (e.g. SHA-256 of a JSON tuple `[userId, "CLAIM", idempotencyKey]`; use the PRD's `clm_` prefix and first 32 hex characters).
5. Compute `requestHash = SHA256(canonicalJSON({lotId, needId, quantity}))` with stable key ordering.
6. Strongly read `Claims[claimId]`. If it exists and `requestHash` matches, return the existing claim without changing stock (HTTP 200, header `Idempotent-Replay: true`). If it exists with a different request hash, return HTTP 409 `IDEMPOTENCY_KEY_REUSED`.
7. Strongly load the lot and need. Confirm existence, active/open state and compatibility. Derive `cpId` from the lot and `shelterId` from the need; never accept these authoritative values from the request.
8. Query all due active holds for that lot from `ActiveReservations` using a strongly consistent base-table Query. Expire them through the same atomic transition before attempting a new claim. If another request already expired a hold, ignore that losing transition after verifying current status.
9. Attempt the transaction below.

### Five-item `TransactWriteItems` claim transaction

All five actions must commit or none may commit. Every action targets a distinct item.

| # | Item | Action and condition | Effect |
|---|---|---|---|
| 1 | `InventoryLots[lotId]` | Update; condition `availableQty >= :q` | `availableQty -= q`; `reservedQty += q` |
| 2 | `ShelterNeeds[needId]` | Update; condition `status = OPEN AND remainingQty >= :q` | `remainingQty -= q`; `reservedQty += q` |
| 3 | `Claims[claimId]` | Conditional Put; `attribute_not_exists(claimId)` | Create `RESERVED` claim with authoritative IDs, volunteer, quantity, timestamps, `expiresAt`, and `requestHash` |
| 4 | `ActiveReservations[lotId, reapAfterClaim]` | Conditional Put; key must not exist | Create active hold with `reapAfterMs = expiresAt + 10-minute grace`, claim ID, quantity, need ID and expiry |
| 5 | `InventoryEvents[lotId, eventId]` | Conditional Put; event key must not exist | Append `RESERVATION_CREATED` event with actor, time and bucket deltas |

The `remainingQty` field exists because the need-capacity condition must compare a stored attribute directly. Make sure all arithmetic updates use DynamoDB update expressions and all conditions are evaluated by DynamoDB, not by a preceding client read.

### Idempotency and failures

- The claim row is the durable idempotency record; do not rely solely on DynamoDB `ClientRequestToken`, whose documented window is 10 minutes.
- The browser reuses the same idempotency key for retries of one action and creates a new UUID for a new action.
- If two identical requests race and one transaction loses on the conditional claim Put, do a strongly consistent GetItem and return replay success if the stored request hash matches.
- If same key/different body, return 409 `IDEMPOTENCY_KEY_REUSED`.
- Retry `TransactionConflict` and appropriate transient throttling/service failures with bounded exponential backoff and full jitter. The PRD proposes up to 8 attempts and a 3-second total retry budget, with per-delay capped at `min(400ms, 25ms * 2^attempt)`. Tune within the Lambda timeout.
- A confirmed lot available-quantity condition failure is 409 `INSUFFICIENT_STOCK`.
- A confirmed need status/capacity condition failure is 409 `NEED_CLOSED` or `NEED_CAPACITY_EXCEEDED`.
- Exhausted transient retries return 503 `CONTENTION_RETRY_LATER` with `retryable: true`, never falsely return out-of-stock.
- Parse `TransactionCanceledException` cancellation reasons carefully. If a specific reason cannot be identified reliably from the SDK response, perform safe strongly consistent reads for diagnosis; do not guess.

A 20-request concurrency test against 10 available units is a release blocker. It must end with exactly 10 successful reservations, exactly 10 real insufficient-stock outcomes, `availableQty=0`, `reservedQty=10`, no negative counters, no duplicate claims and no exhausted-retry 503s. The test harness may retry a 503 using the same idempotency key for diagnostic/recovery testing, but the release-blocker run must ultimately achieve the stated outcome without hiding systemic contention.

## 6. Other atomic transitions

Every inventory or need commitment change must use one DynamoDB transaction, update the claim's expected status conditionally, update all relevant counters, delete/create `ActiveReservations` as required, and append exactly one event. No direct writes to bucket counters from frontend or ad-hoc admin screens.

- **Cancel (`RESERVED -> CANCELLED`):** claimant or organizer; lot `reserved -> available`; need `reserved` decreases and `remainingQty` increases; delete active hold; append event. Only before collection.
- **Expire (`RESERVED -> EXPIRED`):** reaper; same stock restoration as cancel; require due time `now >= expiresAt + grace`, expected status `RESERVED`, and active hold exists; delete hold; append event.
- **Collect (`RESERVED -> COLLECTED`):** claimant; lot and need `reserved -> inTransit`; delete active hold; append event. Claim status condition ensures first transition wins even if the displayed `expiresAt` has passed but reaper has not yet transitioned it.
- **Delivery report:** claimant reports integer `d` where `0 <= d <= claimed quantity q`. If `d=q`, move lot/need inTransit `q -> delivered` and set `DELIVERED`. If `d<q`, move only `d` to delivered, leave `q-d` in in-transit, set `DISPOSITION_PENDING`, and store delivered and undelivered quantities.
- **Disposition `RETURN_TO_LOT`:** organizer only; for remainder `r`, move lot inTransit `r -> available`, decrease need inTransit by `r`, increase need remaining by `r`, append event; finalize as `PARTIALLY_DELIVERED` if `d>0`, else `FAILED`.
- **Disposition `WRITE_OFF`:** organizer only; move lot inTransit `r -> writtenOff`, decrease need inTransit by `r`, increase need remaining by `r`, append event; finalize as `PARTIALLY_DELIVERED` if `d>0`, else `FAILED`.
- **Reinstate (`EXPIRED -> COLLECTED`):** organizer only; only if lot available stock and need capacity are sufficient; move lot `available -> inTransit`, need `remaining -> inTransit`; append correction event. Otherwise 409 and no changes.
- **Available-stock correction:** organizer or assigned CP manager may increase/decrease total and available together for count correction, or move available to writtenOff for a loss/write-off; require reason, non-negative counters, ownership check and append event.
- **Need edit:** conditional version update; `requiredQty` cannot fall below delivered quantity; adjust `remainingQty` by the change in required quantity; allow it to become negative to expose over-commitment; increment version and timestamp. `itemType`, `size`, `shelterId` immutable.
- **Need withdrawal:** set `WITHDRAWN`; block new claims; retain existing claims and flag for organizer review.

For every transition assert the lot and need invariants, claim state consistency and ActiveReservations consistency. Do not use a generic “set status” endpoint that bypasses transition-specific validation.

## 7. REST API surface

Base path: `/api/v1`. All application routes require a valid Cognito JWT.

Implement these routes with request/response DTOs, validation, role checks, ownership checks and tests:

| Method + path | Purpose | Authorization |
|---|---|---|
| `GET /me` | Current profile and permissions | Authenticated |
| `GET /collection-points` | List active collection points | Authenticated |
| `POST /collection-points` | Create collection point | Organizer |
| `PATCH /collection-points/{cpId}` | Edit point metadata/active | Organizer |
| `GET /shelters` | List active shelters | Authenticated |
| `POST /shelters` | Create shelter | Organizer |
| `PATCH /shelters/{shelterId}` | Edit shelter metadata | Organizer |
| `GET /inventory-lots` | Browse/filter lots | Authenticated |
| `POST /inventory-lots` | Create donation lot | Organizer or manager assigned to its `cpId` |
| `GET /inventory-lots/{lotId}` | Lot detail/buckets | Authenticated |
| `POST /inventory-lots/{lotId}/adjustments` | Correct available stock/write off available units with reason | Organizer or assigned CP manager |
| `GET /shelter-needs` | Browse OPEN needs | Authenticated |
| `POST /shelter-needs` | Create need | Owning coordinator or organizer |
| `PATCH /shelter-needs/{needId}` | Edit quantity/priority/deadline using `version` | Owning coordinator or organizer |
| `POST /shelter-needs/{needId}/withdraw` | Withdraw need | Owning coordinator or organizer |
| `POST /claims` | Create reservation; requires `Idempotency-Key` | Volunteer |
| `GET /claims/mine` | List caller's claims | Volunteer |
| `GET /claims/{claimId}` | Claim details within permitted scope | Claimant, organizer, related coordinator per policy |
| `GET /claims` | Organizer claim/disposition queue | Organizer |
| `POST /claims/{claimId}/cancel` | Cancel RESERVED claim | Claimant or organizer |
| `POST /claims/{claimId}/collect` | Mark COLLECTED | Claimant |
| `POST /claims/{claimId}/delivery-report` | Report delivered quantity | Claimant |
| `POST /claims/{claimId}/disposition` | `RETURN_TO_LOT` or `WRITE_OFF` | Organizer |
| `POST /claims/{claimId}/reinstate` | Reinstate expired claim as collected if safe | Organizer |
| `GET /inventory-lots/{lotId}/events` | Lot audit history | Organizer; P1 UI/API if time permits |

The PRD also requires organizer role assignment. Add the smallest secure endpoint needed (for example `PATCH /users/{userId}/role`) and document it in `docs/api.md`; only an organizer may call it. Do not add a self-service role escalation route.

Use this error model consistently:

- `400 VALIDATION_ERROR`
- `401 UNAUTHENTICATED`
- `403 FORBIDDEN`
- `404 NOT_FOUND`
- `409 INSUFFICIENT_STOCK`
- `409 NEED_CAPACITY_EXCEEDED` / `NEED_CLOSED`
- `409 INVALID_STATE_TRANSITION`
- `409 IDEMPOTENCY_KEY_REUSED`
- `409 VERSION_CONFLICT`
- `503 CONTENTION_RETRY_LATER`
- `429 RATE_LIMITED`
- `500 INTERNAL_ERROR`

Return a stable JSON envelope, correlation/request ID, and safe user-facing message. Never expose stack traces, AWS credentials, internal table names or sensitive personal data in errors.

## 8. Frontend experiences

Build real role-aware screens, not static mockups:

1. Sign up/sign in: Cognito email/password flow, validation and useful errors; default role is volunteer.
2. Volunteer home: open needs, available lots, nearby points, active claims, expiry warning and over-commitment alerts.
3. Inventory browse: list-first with optional map toggle; filters by item type, size, condition and availability; location and available quantity; last-updated marker.
4. Lot detail: five inventory buckets, attributes, collection point and compatible open needs; only an eligible volunteer sees claim action.
5. Need browse/detail: shelter, item, size, required/reserved/in-transit/delivered/remaining quantities, priority, optional deadline and over-commitment state.
6. Claim flow: choose a compatible need and lot, enter positive integer quantity, show available stock and need capacity, confirm reservation duration, prevent double-submit and show success/error state.
7. My claims: status, lot, shelter, quantity, expiry, pickup details; cancel only while RESERVED, collect only while RESERVED, delivery report only while COLLECTED.
8. Collection-point manager dashboard: assigned points only, add lot form, current inventory and available-stock correction.
9. Shelter dashboard: own needs only, create/edit/withdraw, linked claims, over-commitment state and optional non-blocking receipt confirmation (U1 provisional).
10. Organizer dashboard: global inventory summary, active/overdue claims, over-committed needs, disposition queue, role assignment and audit-history entry point (history UI is P1).

UX requirements:

- Responsive mobile-first layout, large touch targets, clear status badges and minimal cognitive load.
- Every async operation has loading, success, empty and error states.
- Disable duplicate submit while a mutation is pending; idempotency remains a backend guarantee.
- Show stale-data refresh timestamps. On a stale claim conflict, explain that availability changed and refresh data.
- Make quantity fields positive integers, with client validation plus mandatory server validation.
- Phone numbers are not visible to unrelated volunteers or shelter coordinators. Only organizer visibility is guaranteed for MVP; do not expose phone numbers in general list responses.
- Use Leaflet/OpenStreetMap with attribution. Haversine distance sorting is P0; map polish is P1.
- No SMS/email, photo uploads, route optimization or multi-volunteer workflow in MVP.

## 9. Seed data, testing and release gates

### Seed data (provisional)

Create a safe, rerunnable seed/bootstrap script for:

- one organizer;
- two collection-point managers;
- two shelter coordinators;
- five normal volunteers;
- twenty separate load-test volunteers;
- at least two collection points and two shelters;
- several inventory lots and shelter needs.

Do not commit passwords or credentials. Use environment variables or a controlled Cognito admin flow. Clearly distinguish demo identities from real users. Make the seed script idempotent or fail clearly on duplicate IDs.

### Test stack

Use Vitest for unit tests. Add backend integration tests and a repeatable concurrency runner. Test actual DynamoDB transaction behavior in an isolated sandbox or an appropriate local integration environment; do not claim correctness solely from mocked unit tests.

Must-have tests:

- Inventory creation and available-stock adjustment invariants.
- Compatible and incompatible lot/need claims.
- Partial-quantity claim.
- 20 simultaneous distinct volunteer claims against a lot with 10 available units and a need with at least 20 remaining.
- Same idempotency key/same payload replay.
- Same idempotency key/different payload returns 409.
- Lambda/client timeout retry does not double-deduct.
- Cancellation, collection and expiry racing; exactly one wins.
- Per-lot expiry Query uses strongly consistent base-table read and correct sort-key bound.
- Global expiry Scan paginates and does not double-restore.
- Need reduction below commitments shows over-commitment and preserves claims.
- Stale need edit returns VERSION_CONFLICT.
- Withdrawal blocks new claims but leaves existing claims intact.
- Full, partial and zero delivery; return-to-lot and write-off.
- Reinstate success and insufficient-stock failure.
- Every role's allowed and forbidden API operations, cross-point and cross-shelter access.
- Phone privacy and authorization on API responses.

After each tested operation, assert:

1. For every lot: `totalQty` equals the sum of five buckets and no bucket is negative.
2. For every need: `remainingQty = requiredQty - reservedQty - inTransitQty - deliveredQty`.
3. For each lot: `reservedQty` equals the sum of quantities of its `RESERVED` claims and matching active reservation records.
4. Each ActiveReservations row corresponds to exactly one `RESERVED` claim.
5. Each claim is in exactly one valid state and has valid transition timestamps.
6. Each committed stock change has exactly one matching append-only event.

The 20-vs-10 test is a release blocker. Expected: exactly 10 successes, 10 genuine insufficient-stock results, available 0, reserved 10, no 503 retry exhaustion and no invariant violation.

### Cost, security and operations

- Set an AWS Budget alert before deploying or load testing.
- Check AWS account identity, remaining credits, Lambda concurrency quota in `ap-south-1`, and service limits before the load test. Do not assume an account has new-account credits.
- DynamoDB on-demand is the default candidate. Transactions cost more capacity than ordinary single-item writes; monitor usage and contention.
- PITR is optional after checking current `ap-south-1` pricing and expected table size; it is not a release blocker.
- Use least-privilege IAM. The router and reaper should have distinct roles if practical; router-only and reaper-only permissions should be separated.
- Structured CloudWatch logs should include request ID, operation, actor ID (not private profile fields), result code and elapsed time. Never log passwords, JWTs, access tokens or full phone numbers.
- Add one CloudWatch alarm for API Lambda errors and expose transaction conflict metrics/log counts for the demo.
- Use environment-specific configuration. Commit `.env.example`, never `.env.local`, credentials or cloud tokens.

## 10. Repository structure and engineering standards

Use a monorepo similar to:

```text
blanket-run/
  apps/
    web/                       # React + TypeScript + Vite + Tailwind
  packages/
    shared/                    # DTOs, enums, validators, API contracts
  infra/                       # Amplify Gen 2 candidate or CDK stack
  services/
    api/                       # Router Lambda, handlers and domain services
    reaper/                    # Expiry Lambda
  scripts/
    seed.ts
    load-concurrency.ts
  tests/
    unit/
    integration/
    concurrency/
  docs/
    Blanket_Run_PRD_v0.9.md
    architecture.md
    api.md
    implementation-decisions.md
    implementation-status.md
    demo-script.md
  .env.example
  README.md
```

Follow these engineering practices:

- TypeScript strict mode where feasible.
- Shared DTOs/enums/validation across frontend and backend where appropriate.
- Small route handlers and domain functions; keep transaction construction testable.
- No DynamoDB access from the browser.
- Avoid duplicating domain rules between UI and Lambda; backend is authoritative.
- Use stable API response shapes and centralized error mapping.
- Paginate DynamoDB scans and queries.
- Use UTC ISO timestamps in APIs and store epoch milliseconds for expiry comparisons.
- Keep all resource names, table names, Cognito IDs and API URLs in deployment outputs/environment variables.
- Add lint, typecheck, unit test, build and deployment scripts.
- Pin dependency versions through the chosen package manager lockfile.
- Document all meaningful deviations from the PRD.

## 11. Delivery milestones and expected outputs

Work in this order. Do not polish the frontend before the transactional core works.

### M0 — infrastructure spike

- Inspect repository and installed toolchain.
- Verify AWS credentials through the configured AWS CLI without printing secrets.
- Verify `ap-south-1`, budget alert, Lambda concurrency quota and required permissions.
- Run the 30-minute Amplify Gen 2 or CDK spike.
- Deploy authenticated hello Lambda + HTTP API + one DynamoDB table.
- Record selected deployment path and exact commands.

**Exit gate:** valid JWT can call the endpoint, invalid JWT is rejected, Lambda can write/read DynamoDB, and deployment path is recorded.

### M1 — schema and claim engine

- Create eight tables and three GSIs.
- Implement shared types and request validation.
- Implement user loading/authorization.
- Implement inventory lot and need creation.
- Implement idempotent five-item claim transaction and cancellation.
- Implement diagnostic/error mapping and bounded retry.
- Write concurrency runner and invariant checker.

**Exit gate:** the release-blocker 20-vs-10 test passes against the actual isolated DynamoDB backend; no UI is required yet.

### M2 — lifecycle and expiry

- Implement collect, full/partial/zero delivery and disposition.
- Implement available-stock adjustments.
- Implement need edit/withdraw and over-commitment.
- Implement ActiveReservations per-lot reaping and EventBridge global sweep.
- Implement organizer reinstate.

**Exit gate:** all state transitions, races and accounting invariants pass integration tests.

### M3 — frontend and role workflows

- Implement Cognito sign-up/sign-in and `/me` bootstrapping.
- Build role-specific navigation and screens.
- Integrate APIs, polling, stale-state handling and over-commitment badges.
- Implement nearest-first distance sorting and Leaflet map if time permits.

**Exit gate:** seeded end-to-end donation-to-delivery workflow works on phone-sized and desktop viewports.

### M4 — hardening and submission

- Run complete unit, integration, authorization and concurrency suites.
- Check security/privacy, secret scanning, build and deploy.
- Complete README, architecture and API docs.
- Create demo data and a three-minute storyboard/video.
- Verify public GitHub repository and signed-out YouTube playback.
- Verify final submission deadline on the submission form.

**Exit gate:** all P0 criteria pass, AWS integration is visible in the video, and no known correctness/security blocker remains.

## 12. Three-person work split (suggested, not confirmed)

- Member A: AWS infrastructure, Cognito/API setup, DynamoDB schema, claim engine, expiry and transactions.
- Member B: React screens, responsive layout, auth integration, inventory/need/claim UI, polling and map.
- Member C: seed/bootstrap script, tests and concurrency runner, README, architecture docs, demo video and writeup.

The team must assign names explicitly. Every member should review the core inventory invariants and test results.

## 13. Hackathon and submission constraints

- Project is a new build. The team reported no repository/code before the official opening on 17 December 2026 at 8:00 AM IST. Preserve truthful Git history; never fabricate timestamps, squash/rewrite history to hide when work happened, or import an old project as new.
- The team has three members. Every member must individually satisfy rules, register and verify their own student details.
- Use AWS genuinely in the deployed project and visibly show AWS in the demo; mentioning AWS in text alone is insufficient.
- Declare AI coding tools accurately. The team currently reports ChatGPT and Claude; update the writeup if other tools are used.
- Submission requires a public repository, a YouTube demo video under three minutes (public or unlisted and tested signed out), and a short writeup explaining the problem, implementation and AWS use.
- The official event page lists a midnight close on 20 December 2026, but the exact submission-form timestamp must be checked directly. Until confirmed, use the PRD's internal cutoff of the evening of 19 December; do not assume midnight means the end of the day.
- Regular participation eligibility and Amazon fast-track eligibility are separate. Do not claim fast-track qualification for any member without checking individual graduation year, Builder Center verification and the applicable official terms. The project build must not depend on fast-track selection.

## 14. Required final delivery

At completion, provide:

1. Working frontend and backend source code in the repository.
2. Infrastructure-as-code and repeatable deploy instructions.
3. `.env.example` with variable names only and no secrets.
4. Idempotent seed/bootstrap tooling and demo dataset.
5. Unit, integration, authorization and concurrency tests; include the exact command and captured outcome of the 20-vs-10 test.
6. `README.md` with prerequisites, local setup, environment configuration, run/test/build/deploy instructions, AWS resource overview and limitations.
7. `docs/architecture.md`, `docs/api.md`, `docs/implementation-decisions.md`, `docs/implementation-status.md`, and `docs/demo-script.md`.
8. A clear list of deployed AWS resource names/regions and how to find the corresponding API, Lambda, DynamoDB and CloudWatch evidence; do not include secrets.
9. A list of remaining known issues and any PRD deviations.

Do not report a feature as complete unless it is implemented, integrated and tested. If deployment cannot be performed because credentials, quotas or permissions are unavailable, complete the code and tests that can be run locally, state the exact blocker, and provide reproducible deployment commands rather than pretending deployment succeeded.

## 15. Start now

Read `Blanket_Run_PRD_v0.9.md`, inspect the repository and toolchain, report your initial assessment and plan, then execute M0. Continue through the milestones, updating the implementation status as you go. Prioritize the claim engine, correctness and authorization over visual polish. Produce a functioning project, not another requirements document.
