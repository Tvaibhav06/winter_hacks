# Blanket Run

Product Requirements Document

A volunteer coordination system for reliable winter-donation inventory, pickup claims and shelter deliveries.

> **DOCUMENT STATUS**
>
> Version 0.9 | Working draft for implementation
> Prepared: 18 December 2026 | Source: Blanket Run Architecture Review (18 December 2026)
> Scope: One generic volunteer organization • Three-person hackathon team • AWS-first implementation

| **Document field**         | **Value**                                                                                                           |
|----------------------------|---------------------------------------------------------------------------------------------------------------------|
| **Project / track**        | Blanket Run — Winter Hacks by WeMakeDevs                                                                            |
| **Hackathon window**       | 17–20 December 2026 (India Standard Time)                                                                           |
| **Product type**           | Mobile-first responsive web application                                                                             |
| **Primary users**          | Volunteers, collection-point managers, shelter coordinators, organizer/admin                                        |
| **Preferred AWS services** | Amplify Hosting, Cognito, API Gateway HTTP API, Lambda, DynamoDB, EventBridge, CloudWatch                           |
| **Status of decisions**    | Confirmed architecture decisions plus provisional defaults for unresolved U1–U9; factual checks U10–U12 remain open |

**CONFIDENTIALITY / USE**

This is an implementation planning document for the hackathon project. It does not claim an existing NGO partnership, production deployment, verified operating metrics or confirmed eligibility for every team member.

# Document map

| **Section** | **Contents**                                      |
|-------------|---------------------------------------------------|
| **1**       | Executive summary and product context             |
| **2**       | Goals, non-goals and success measures             |
| **3**       | Personas, roles and permissions                   |
| **4**       | Core concepts and end-to-end workflow             |
| **5**       | Functional requirements                           |
| **6**       | Business rules and state machine                  |
| **7**       | UX, screens and interaction requirements          |
| **8**       | System architecture and AWS responsibilities      |
| **9**       | DynamoDB data model and access patterns           |
| **10**      | API contract and error model                      |
| **11**      | Transactional correctness and concurrency         |
| **12**      | Non-functional requirements, security and privacy |
| **13**      | Testing and acceptance plan                       |
| **14**      | Deployment, environments and operations           |
| **15**      | MVP scope and implementation plan                 |
| **16**      | Hackathon demo and submission readiness           |
| **17**      | Assumptions, open decisions and risks             |
| **18**      | Appendix: field glossary and external references  |

> **HOW TO READ THIS PRD**
>
> Requirements are testable and tagged P0/P1/P2. Decisions from the architecture review are preserved. Items U1–U9 are treated as provisional recommended defaults so implementation can proceed; U10–U12 are factual checks that cannot be inferred from the architecture review.

# 1. Executive summary and product context

Blanket Run helps one volunteer organization coordinate donated blankets and jackets from multiple collection points to multiple shelters. It replaces fragmented stock visibility and manual pickup coordination with a shared application for inventory lots, shelter needs, volunteer reservations, pickup status and delivery outcomes.

The defining product problem is inventory correctness under concurrent activity. A stale screen must never allow two volunteers to reserve the same units. A shelter may also reduce or withdraw a need after stock has been reserved. Existing reservations must remain explicit and traceable; the system must never silently shrink or reassign them.

> **PRODUCT PROMISE**
>
> Every unit of donated stock is accounted for in exactly one inventory bucket, and every reservation is represented by a durable claim with a controlled lifecycle.

## 1.1 Problem statement

In the assumed operating workflow, donors drop donations at collection points; managers record quantities; shelter coordinators communicate needs; organizers coordinate distribution through spreadsheets, messaging and calls; and volunteers arrange pickups manually. This creates delayed or stale stock information, duplicated claims, weak visibility into committed stock and confusion when shelter needs change. This workflow is a product scenario, not a statement about a named partner organization.

## 1.2 Product vision

Provide a simple, mobile-first coordination workspace where an organizer can see what is available, what is committed, what is in transit and what has been delivered; where a shelter can express changing needs; and where a volunteer can claim, collect and deliver a specific quantity with a reliable record.

## 1.3 Product principles

- Correctness before convenience: every stock-changing action is validated and committed atomically.

- One source of truth: DynamoDB records the authoritative stock, need, claim and audit state.

- Visible exceptions: over-commitment, expiry, partial delivery and failed transitions are shown explicitly.

- Human control for exceptions: no automatic claim shrinking or stock reassignment when a need changes.

- Hackathon-sized scope: deliver the full donation-to-delivery path before adding notifications or advanced routing.

# 2. Goals, non-goals and success measures

## 2.1 Goals

- Give users a live-enough view of available inventory lots and open shelter needs.

- Allow a volunteer to reserve a partial quantity of a compatible lot against a specific shelter need.

- Prevent overselling and duplicate deductions under concurrent claims and client retries.

- Track reservations through collection, delivery and any undelivered-stock disposition.

- Allow shelter coordinators to revise or withdraw needs without silently changing existing claims.

- Give organizers visibility into over-commitment, expiry, inventory history and exceptions.

## 2.2 Non-goals for the MVP

- Multi-organization tenancy or cross-NGO data isolation.

- Native iOS/Android apps or app-store distribution; the MVP is a responsive web app.

- Route optimization, live navigation or paid road-routing services.

- SMS/email, push notifications, photo proof of delivery or external messaging integrations.

- Multi-volunteer claims, pooled delivery runs or one claim covering multiple shelters/collection points.

- Automated stock reassignment when shelter needs change.

- Advanced analytics, machine learning, donor CRM or payment processing.

## 2.3 Success measures

| **Metric**                   | **Definition**                                                                                    | **MVP target / validation**                                                                            |
|------------------------------|---------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------|
| **Oversold stock incidents** | Number of committed operations causing a lot bucket below zero or allocating more than available. | 0; enforced by transaction conditions and invariant tests.                                             |
| **Concurrent claim success** | Successful claims when 20 users request 1 unit each from a lot containing 10.                     | Exactly 10 successes and 10 genuine insufficient-stock outcomes.                                       |
| **Inventory accounting**     | For every lot, totalQty equals the sum of five mutually exclusive buckets.                        | 100% invariant pass after every tested transition.                                                     |
| **Need accounting**          | remainingQty equals requiredQty minus reserved, in-transit and delivered quantities.              | 100% invariant pass after every tested transition.                                                     |
| **Workflow completion**      | A seeded donation can be claimed, collected and delivered or dispositioned end to end.            | Demonstrated in the submitted video.                                                                   |
| **Shelter fulfillment**      | Delivered quantity divided by current required quantity, with over-commitment shown separately.   | Visible on need detail and organizer dashboard; no numeric impact claim without real-world pilot data. |

*Targets are prototype acceptance targets, not claims of proven real-world impact. Time-to-delivery can be measured in a future pilot using donation-created and delivery-confirmed timestamps.*

# 3. Personas, roles and permissions

The system uses four primary roles. A user has one primary application role for the MVP. Cognito authenticates the user; the Users DynamoDB table is the source of truth for role and ownership assignments. The API Lambda checks role and resource ownership on every request.

| **Role**                     | **Allowed actions**                                                                                                                                                                                                  | **Restrictions**                                                                                                 |
|------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------|
| **Volunteer**                | Browse lots and needs; claim a quantity; view own claims; cancel own RESERVED claim; mark own claim collected; report delivered quantity; confirm receipt only if the U1 provisional workflow includes it.           | Cannot create lots or needs; cannot view another volunteer’s claims or phone number; cannot resolve disposition. |
| **Collection-point manager** | Create lots at assigned collection points; view inventory and claims for assigned points.                                                                                                                            | Cannot access other points; cannot edit shelter needs; cannot resolve dispositions.                              |
| **Shelter coordinator**      | Create, edit and withdraw needs for own shelter; view claims against those needs; confirm receipt (non-blocking, provisional U1).                                                                                    | Cannot edit other shelters; cannot see volunteer phone numbers.                                                  |
| **Organizer/admin**          | Manage reference data; assign roles and ownership; view all lots, needs and claims; cancel pre-collection claims; resolve disposition; reinstate expired claims when safe; view phone numbers and inventory history. | Cannot edit stock counters directly; every stock change must go through a validated transaction.                 |

## 3.1 Account lifecycle

- Volunteer self-registration is open. After sign-up, the application creates or confirms a Users record with role VOLUNTEER.

- All elevated roles are granted by an organizer through an authorized role-assignment operation.

- Collection-point managers receive one or more assigned cpIds. Shelter coordinators receive one shelterId.

- Role and assignment changes take effect on the next API request because Lambda reads the Users record as the application authorization source.

- The first organizer account is bootstrapped through a controlled seed/admin procedure; no default password is committed to Git.

## 3.2 Authorization matrix

| **Operation**                  | **Volunteer**    | **CP manager**                       | **Shelter coordinator**           | **Organizer**                                          |
|--------------------------------|------------------|--------------------------------------|-----------------------------------|--------------------------------------------------------|
| Browse public operational data | Yes              | Yes                                  | Yes                               | Yes                                                    |
| Create inventory lot           | No               | Assigned cpId only                   | No                                | Any point                                              |
| Create/edit/withdraw need      | No               | No                                   | Own shelter only                  | Any shelter                                            |
| Claim / cancel own claim       | Yes / own only   | Yes / own only                       | Yes / own only                    | Yes / any pre-collection                               |
| Collect / report delivery      | Own claim        | Own claim                            | No                                | No, except approved correction                         |
| Resolve disposition            | No               | No                                   | No                                | Yes                                                    |
| Assign roles / ownership       | No               | No                                   | No                                | Yes                                                    |
| View phone number              | Own profile only | No                                   | No                                | Yes; also claim volunteer only if policy later changes |
| Inventory event history        | No               | Assigned point only if later enabled | Own-need history if later enabled | Yes                                                    |

# 4. Core concepts and end-to-end workflow

| **Concept**            | **Definition**                                                                                                           |
|------------------------|--------------------------------------------------------------------------------------------------------------------------|
| **Collection point**   | A physical location where donated goods are received and stored. Identified by cpId and coordinates.                     |
| **Shelter**            | A receiving location with its own coordinator and requirements. Identified by shelterId.                                 |
| **Inventory lot**      | A homogeneous quantity of one item type, size, condition and collection point. It can be reserved in partial quantities. |
| **Shelter need**       | A requirement for a quantity of one item type, optionally constrained by size, with priority and optional deadline.      |
| **Claim**              | A single volunteer’s reservation and subsequent pickup/delivery record linking exactly one lot to exactly one need.      |
| **Active reservation** | A separate record used to find holds that are due to expire. It exists only while a claim is RESERVED.                   |
| **Inventory event**    | Append-only record of a stock-changing operation, written atomically with the stock changes.                             |

## 4.1 End-to-end happy path

> 1\. Organizer creates the collection points and shelters; initial reference data may be seeded for the demo.
>
> 2\. A donor hands goods to a collection point. A manager or organizer records a donation lot with type, size, condition and quantity.
>
> 3\. A shelter coordinator creates a need with type, optional size, quantity, priority and optional deadline.
>
> 4\. A volunteer browses compatible open needs and inventory lots, chooses a lot and need, and requests a quantity.
>
> 5\. The API validates the caller, expires overdue holds for the selected lot, and attempts one atomic reservation transaction.
>
> 6\. On success, the claim is RESERVED for three hours (plus a provisional ten-minute grace before reaping). Available stock and need remaining quantity decrease immediately.
>
> 7\. The volunteer marks the claim COLLECTED at pickup. The quantity moves from reserved to in-transit.
>
> 8\. The volunteer reports delivered quantity. Full delivery completes the claim. Partial or zero delivery moves the claim to DISPOSITION_PENDING.
>
> 9\. An organizer returns undelivered stock to the lot or writes it off. The claim then ends as PARTIALLY_DELIVERED or FAILED.

## 4.2 Compatibility rules

- Lot itemType must equal need itemType.

- If a need specifies a size, lot size must match. If the need size is omitted, any lot size of the same item type is compatible.

- A claim must reference the selected lot, need, collection point and shelter. The backend derives cpId and shelterId from authoritative records; it does not trust client-supplied ownership fields.

- Only OPEN needs can receive new claims. WITHDRAWN needs cannot receive new claims.

- Claim quantity must be a positive integer and cannot exceed either the lot available quantity or the need remaining quantity at transaction time.

# 5. Functional requirements

Priority definitions: P0 = required for a valid MVP; P1 = valuable if time permits; P2 = future enhancement. All P0 acceptance criteria must pass before submission.

| **ID**     | **Area**                         | **Priority**   | **Requirement**                                                                                                                             | **Acceptance criteria**                                                                                                                                              |
|------------|----------------------------------|----------------|---------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **FR-001** | Authentication                   | P0             | Users can sign up, sign in and sign out through Cognito. API routes require a valid JWT except explicitly public static assets.             | A volunteer can create an account, sign in and call an authenticated endpoint; a missing/invalid token is rejected.                                                  |
| **FR-002** | User profile and role bootstrap  | P0             | The system stores name, email, optional phone, primary role and role-specific assignments in Users.                                         | A newly registered user is VOLUNTEER by default; an organizer can assign an elevated role and its ownership scope.                                                   |
| **FR-003** | Reference data                   | P0             | Organizers can create and edit collection points and shelters with name, address, latitude and longitude.                                   | New records appear in relevant lists and map views; non-organizers cannot create them.                                                                               |
| **FR-004** | Create inventory lot             | P0             | Organizer or assigned collection-point manager creates a lot with itemType, size, condition and positive total quantity.                    | New lot starts with availableQty=totalQty and all other buckets zero; unauthorized cpId is rejected.                                                                 |
| **FR-005** | Browse inventory                 | P0             | Users can browse active lots with available quantity, item attributes, collection point and distance where a location is available.         | Filters by itemType, size, condition and availability work; stale stock is rechecked by the API on claim.                                                            |
| **FR-006** | Create shelter need              | P0             | A shelter coordinator creates a need for their own shelter with itemType, optional size, required quantity, priority and optional deadline. | Need starts OPEN; remainingQty=requiredQty; no user can create a need for another shelter.                                                                           |
| **FR-007** | Edit and withdraw need           | P0             | Shelter coordinator or organizer changes requiredQty, priority or deadline, using optimistic version checking; coordinator may withdraw.    | Delivered quantity cannot be reduced below; a reduction below committed quantity creates over-commitment without modifying claims; withdrawn needs block new claims. |
| **FR-008** | Browse needs                     | P0             | Users can browse OPEN shelter needs and see quantity remaining, priority, deadline, shelter and over-commitment state.                      | Need data is refreshed by polling; the backend rejects claims against a closed or overcommitted need.                                                                |
| **FR-009** | Create claim / reserve stock     | P0             | Volunteer reserves a positive integer quantity from one compatible lot against one OPEN need.                                               | One transaction updates lot, need, claim, active-reservation and event records; it either commits all five or none.                                                  |
| **FR-010** | Idempotent claim retry           | P0             | Client sends an Idempotency-Key UUID and reuses it for retries of the same user action.                                                     | Same key and same payload returns the original claim without another deduction; same key with different payload returns 409.                                         |
| **FR-011** | Claim list and detail            | P0             | Volunteer views own claims; other roles see only claims within their scope; organizers can view all.                                        | Role filters are enforced by API, not just the UI.                                                                                                                   |
| **FR-012** | Cancel reservation               | P0             | Claimant or organizer cancels a claim only while status is RESERVED.                                                                        | One transaction restores lot available quantity and need remaining quantity, deletes active hold, updates claim and appends event.                                   |
| **FR-013** | Collect items                    | P0             | Claimant marks RESERVED claim COLLECTED.                                                                                                    | One transaction moves quantity from reserved to inTransit, deletes active hold and writes event; repeated or invalid transition returns 409.                         |
| **FR-014** | Report delivery                  | P0             | Claimant reports delivered quantity d where 0 ≤ d ≤ claimed quantity.                                                                       | If d equals claimed quantity, status becomes DELIVERED; otherwise it becomes DISPOSITION_PENDING and the remainder remains in transit.                               |
| **FR-015** | Resolve undelivered stock        | P0             | Organizer chooses RETURN_TO_LOT or WRITE_OFF for the undelivered remainder.                                                                 | The remaining units move from inTransit to available or writtenOff; claim becomes PARTIALLY_DELIVERED if d\>0 or FAILED if d=0.                                      |
| **FR-016** | Logical expiry                   | P0             | Expired RESERVED claims are eligible for release at expiresAt + grace period. Each claim attempt first reaps expired holds for its lot.     | Expiry is a transactional RESERVED→EXPIRED transition and cannot double-restore stock.                                                                               |
| **FR-017** | Scheduled expiry sweep           | P0             | EventBridge invokes a reaper Lambda every minute to find and expire overdue ActiveReservations.                                             | Reaper paginates through scans, uses transactional status conditions, and safely ignores claims already transitioned.                                                |
| **FR-018** | Over-commitment visibility       | P0             | Need edits can reduce requiredQty below committed quantity; affected need, claims and organizer dashboard display an over-committed flag.   | Existing claims remain unchanged; new claims are blocked while remainingQty is negative or insufficient.                                                             |
| **FR-019** | Organizer correction / reinstate | P0 provisional | Organizer may reinstate an EXPIRED claim as COLLECTED if stock and need capacity can be safely reallocated.                                 | Transaction verifies claim state, lot available quantity and need remaining quantity; otherwise returns 409 and no counters change.                                  |
| **FR-020** | Available-stock correction       | P0             | Organizer or assigned collection-point manager records a quantity correction or loss/write-off against available stock only, with a reason. | Correction cannot modify reserved/in-transit/delivered buckets directly; transaction preserves all lot invariants and writes an audit event.                         |
| **FR-021** | Inventory event history          | P1             | Organizer can view append-only events for a lot, ordered by createdAt.                                                                      | Every committed stock-changing transaction has one corresponding event with actor, type, deltas, timestamp and optional reason.                                      |
| **FR-022** | Nearby distance sorting          | P0             | Users can sort collection points and shelters by straight-line distance from browser location or a manually selected reference point.       | Haversine distance is computed consistently; geolocation denial falls back to manual point or unsorted list.                                                         |
| **FR-023** | Map visualization                | P1             | Map displays collection points and shelters using Leaflet and OpenStreetMap tiles.                                                          | OSM attribution is present; map is supplementary to usable list views.                                                                                               |
| **FR-024** | In-app notification inbox        | P1             | Users can view durable notifications for over-commitment and operational events.                                                            | Inbox is not required for P0; P0 uses badges and dashboard alerts refreshed by polling.                                                                              |
| **FR-025** | Delivery proof photo             | P2             | Future ability to attach delivery photo.                                                                                                    | Requires storage and privacy review; excluded from MVP.                                                                                                              |
| **FR-026** | Route optimization               | P2             | Future multi-stop routing and road route planning.                                                                                          | Excluded from MVP; straight-line distance only.                                                                                                                      |

# 6. Business rules and state machine

## 6.1 Inventory accounting

```text
totalQty = availableQty + reservedQty + inTransitQty + deliveredQty + writtenOffQty
committedQty = reservedQty + inTransitQty + deliveredQty
remainingQty = requiredQty - committedQty
overCommittedQty = max(0, committedQty - requiredQty)
```

The five lot buckets are mutually exclusive. Every unit must be in exactly one bucket at all times. \`remainingQty\` on a need is a stored derived counter maintained transactionally because an atomic condition must compare a directly stored capacity value. Negative remainingQty is allowed only to represent an over-committed need; it blocks new claims.

## 6.2 Claim status model

![Claim lifecycle state machine](blanket_prd_assets/claim_states.png)

*Figure 1. Claim lifecycle; only the documented transitions are permitted.*

| **Transition**                                | **Actor**             | **Inventory effect**                                                | **Rules**                                                          |
|-----------------------------------------------|-----------------------|---------------------------------------------------------------------|--------------------------------------------------------------------|
| **Create → RESERVED**                         | Volunteer             | available → reserved                                                | Atomic claim transaction; claim tied to one lot and one need.      |
| **RESERVED → CANCELLED**                      | Claimant or organizer | reserved → available                                                | Only before collection; remove active hold.                        |
| **RESERVED → EXPIRED**                        | Reaper / claim path   | reserved → available                                                | Only after expiresAt + grace; remove active hold.                  |
| **RESERVED → COLLECTED**                      | Claimant              | reserved → inTransit                                                | First successful transition wins against cancel/expire.            |
| **EXPIRED → COLLECTED**                       | Organizer             | available → inTransit                                               | P0 provisional correction; only if stock and need capacity remain. |
| **COLLECTED → DELIVERED**                     | Claimant              | inTransit → delivered                                               | Reported delivered quantity equals claimed quantity.               |
| **COLLECTED → DISPOSITION_PENDING**           | Claimant              | delivered portion: inTransit → delivered; remainder stays inTransit | Used for partial or zero delivery.                                 |
| **DISPOSITION_PENDING → PARTIALLY_DELIVERED** | Organizer             | remainder → available or writtenOff                                 | Some quantity delivered; all remainder must be resolved.           |
| **DISPOSITION_PENDING → FAILED**              | Organizer             | remainder → available or writtenOff                                 | Zero quantity delivered; all stock dispositioned.                  |

## 6.3 Reservation time rules (provisional)

- Default hold duration is 3 hours from successful claim commit.

- Provisional grace period is 10 minutes. The claim becomes eligible for expiry at expiresAt + 10 minutes; the user interface shows the exact expiry time and an overdue state after expiresAt.

- The reaper and volunteer collection can race. Both condition on claim.status=RESERVED; whichever transaction commits first wins. A losing request receives 409 INVALID_STATE_TRANSITION.

- EventBridge schedule is every minute. The per-lot claim path reaps due holds before attempting a new claim; the scheduled global sweep handles lots with no new claim activity.

- DynamoDB TTL is not used to release stock. ActiveReservations is deleted in the same transaction that cancels, collects or expires a claim.

## 6.4 Shelter need edits and over-commitment

A need can be reduced below its currently committed quantity. The edit must use the version last seen by the editor. The update is rejected if the version is stale, the need is not OPEN, or the new requiredQty is below deliveredQty. If the new requiredQty is below reserved + inTransit + delivered, remainingQty becomes negative and the need is flagged over-committed. Existing claims remain unchanged. The organizer can cancel uncollected claims or allow existing claims to proceed; the system does not auto-reassign them.

Withdrawing a need sets status=WITHDRAWN, blocks new claims and flags existing commitments for organizer review. Existing claims are not silently cancelled. This is a provisional default (U5).

## 6.5 Partial delivery and disposition

The volunteer reports the quantity delivered. If less than the claim quantity is delivered, the remainder remains committed and in transit until an organizer chooses to return it to the source lot or write it off. A partial-delivery claim cannot be closed until the remainder is resolved. Redirecting the remainder to another need is excluded from P0.

# 7. UX, screens and interaction requirements

The interface is a mobile-first responsive single-page application for users who may be coordinating deliveries on a phone. It must optimize for clarity, large touch targets, low cognitive load and explicit transaction outcomes. The map supplements, but does not replace, list-based workflows.

| **Screen**                     | **Primary users**       | **Required elements / behavior**                                                                                                                              |
|--------------------------------|-------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Sign up / sign in**          | All                     | Cognito email/password flow; clear error states; volunteer default role; no self-service role escalation.                                                     |
| **Volunteer home**             | Volunteer               | Open needs, available lots, nearby locations, active claims, prominent expiry and over-commitment notices.                                                    |
| **Inventory browse**           | All authenticated users | List/map toggle; item type, size, condition and availability filters; collection point name; available quantity; last-updated marker.                         |
| **Lot detail**                 | All authenticated users | Lot quantity buckets (read-only display), attributes, collection point, compatible open needs; claim action only for eligible volunteers.                     |
| **Need browse / detail**       | All authenticated users | Shelter, item, size constraint, required/reserved/in-transit/delivered/remaining quantities, priority, deadline, over-commitment badge.                       |
| **Claim quantity flow**        | Volunteer               | Select need and compatible lot; enter integer quantity; show available and need capacity; confirm 3-hour reservation; disable duplicate submit while pending. |
| **My claims**                  | Volunteer               | Claim status, lot, shelter, quantity, expiry, pickup details; cancel button only for RESERVED; collect and delivery actions only for valid states.            |
| **Collection point dashboard** | CP manager              | Assigned points only; add lot form; current inventory; validation for positive quantity and immutable attributes.                                             |
| **Shelter dashboard**          | Shelter coordinator     | Own needs only; create/edit/withdraw; see linked claims and over-commitment; receipt confirmation if U1 is adopted.                                           |
| **Organizer dashboard**        | Organizer               | Global stock summary; active claims; overdue holds; over-committed needs; disposition queue; role assignment; audit/history entry point (P1).                 |

## 7.1 Interaction and feedback requirements

- All stock-changing buttons show a pending state and prevent accidental duplicate taps.

- A successful claim returns the claim ID, reserved quantity and expiresAt. The frontend immediately shows the returned claim even if a secondary GSI list has not yet propagated.

- A 409 response must be translated into a specific message: insufficient stock, need capacity exceeded, need withdrawn/closed, idempotency key reused or invalid state transition.

- A 503 contention response must say the request could not be safely completed and can be retried; it must not claim that stock is unavailable.

- Polling interval is configurable, defaulting to 5–10 seconds. Polling may refresh read models but never determines whether a claim is valid.

- If browser geolocation is denied, the user can choose a default city/location or use the list without distance sorting.

## 7.2 Location behavior

Collection points and shelters store typed address plus latitude/longitude selected on a Leaflet map. The volunteer may share their browser location for nearest-first display; if denied, use a manually selected reference point. Distance is straight-line haversine distance. OpenStreetMap attribution is required, and production use must respect the chosen tile provider’s usage policy; the public OSM tile service is not a guaranteed unlimited free tile API.

# 8. System architecture and AWS responsibilities

The browser hosts a React SPA. Cognito handles authentication and issues JWTs. The browser sends authenticated HTTPS requests to an API Gateway HTTP API using a JWT authorizer. A TypeScript Lambda router performs all application validation, authorization, idempotency and business transactions. DynamoDB stores authoritative state. EventBridge invokes a separate reaper Lambda every minute. CloudWatch captures logs and alarms.

![AWS system architecture](blanket_prd_assets/architecture.png)

*Figure 2. Logical AWS architecture. The Amplify Gen 2 deployment path is subject to a short integration spike.*

| **Service**                        | **Responsibility**                                                                                                   | **Explicit non-responsibility**                                               |
|------------------------------------|----------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------|
| **Amplify Hosting**                | Build and host the frontend from Git; HTTPS; branch/environment deployment.                                          | Does not own stock business logic.                                            |
| **Amazon Cognito**                 | Volunteer sign-up/sign-in, password management and JWT issuance.                                                     | Does not own application role/ownership records.                              |
| **API Gateway HTTP API**           | Public HTTPS API, JWT validation, CORS and Lambda integration.                                                       | Does not decide resource-level permissions.                                   |
| **Lambda API router (TypeScript)** | Input validation, load Users record, authorization, route dispatch, transactions, error mapping and structured logs. | No long-running or batch processing.                                          |
| **Lambda reaper**                  | Scan/query due ActiveReservations and execute expiry transactions.                                                   | No user-facing API behavior.                                                  |
| **DynamoDB**                       | Eight tables, conditional writes and atomic multi-item transactions.                                                 | No arbitrary ad hoc joins; list screens use defined scans/GSIs at this scale. |
| **EventBridge**                    | One-minute scheduled invocation of reaper.                                                                           | Not used as a general event bus or notification fan-out.                      |
| **CloudWatch**                     | Lambda/API logs, API error alarm, transaction-conflict metric.                                                       | No large observability stack in MVP.                                          |

## 8.1 Hosting and backend deployment decision

> **IMPLEMENTATION GATE**
>
> The architecture review selects Amplify Gen 2 only as a candidate, with plain CDK + Amplify Hosting as fallback. Run a 30-minute spike that deploys a hello-world Lambda behind a Cognito-authorized HTTP API and writes/reads one DynamoDB item. If the path is not working quickly, switch to the fallback rather than losing hackathon time.

Important current-docs note: AWS documentation still describes Amplify Gen 2 and its CDK-based HTTP API/Lambda integration, while current Amplify documentation also promotes Gen 3 for new web apps. The architecture review’s preference to exclude Gen 3 is a project-specific choice, not proof that Gen 3 cannot integrate custom resources. The implementation spike must validate the chosen path against this project’s custom API Gateway + Lambda + DynamoDB transaction requirements. [S7–S9]

## 8.2 Explicitly excluded services

- AppSync: not selected because the claim transaction still requires custom Lambda logic and REST is simpler for the MVP.

- S3: no photo uploads or document storage required.

- SNS/SES: no outbound SMS/email required.

- WebSocket subscriptions: polling is sufficient for approximately 50 users; transaction correctness is independent of refresh frequency.

- Route optimization and paid map routing: excluded; use straight-line distance.

# 9. DynamoDB data model and access patterns

Use multiple tables to simplify implementation and debugging. All eight tables are in ap-south-1 (Mumbai), use on-demand capacity, and are updated through the API Lambda. Transactions may span these tables within the same AWS account and Region. Each transaction action targets a distinct item. DynamoDB transactions are atomic and can contain up to 100 actions, subject to service limits. [S1–S3]

| **Table**              | **Primary key**             | **Core attributes**                                                                                                                                                         |
|------------------------|-----------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Users**              | PK userId (Cognito sub)     | email, name, optional phone, role, shelterId?, collectionPointIds\[], createdAt                                                                                            |
| **CollectionPoints**   | PK cpId                     | name, address, lat, lng, active, createdAt                                                                                                                                  |
| **Shelters**           | PK shelterId                | name, address, lat, lng, active, createdAt                                                                                                                                  |
| **InventoryLots**      | PK lotId                    | cpId, itemType, size, condition, totalQty, availableQty, reservedQty, inTransitQty, deliveredQty, writtenOffQty, createdBy, createdAt                                       |
| **ShelterNeeds**       | PK needId                   | shelterId, itemType, size?, requiredQty, remainingQty, reservedQty, inTransitQty, deliveredQty, priority, deadline?, status, version, createdAt, updatedAt, GSI fields      |
| **Claims**             | PK claimId                  | lotId, cpId, needId, shelterId, volunteerId, qty, status, expiresAt, expiresAtMs, requestHash, deliveredQty, undeliveredQty, disposition, transition timestamps, GSI fields |
| **ActiveReservations** | PK lotId; SK reapAfterClaim | reapAfterMs, claimId, qty, needId, expiresAt                                                                                                                                |
| **InventoryEvents**    | PK lotId; SK eventId        | type, bucket deltas, claimId?, actorId, createdAt, reason?                                                                                                                  |

## 9.1 Indexes

| **Index**       | **Table / keys**                                    | **Use**                                   |
|-----------------|-----------------------------------------------------|-------------------------------------------|
| **byShelter**   | ShelterNeeds: GSI PK shelterId; SK createdAt#needId | List needs for one shelter.               |
| **byVolunteer** | Claims: GSI PK volunteerId; SK createdAt#claimId    | List claims for a volunteer.              |
| **byNeed**      | Claims: GSI PK needId; SK createdAt#claimId         | List claims attached to one shelter need. |

No GSI is used for authoritative stock or expiry decisions. GSI reads are eventually consistent. Use strongly consistent base-table Query/GetItem for the ActiveReservations per-lot reap and idempotency replay check. [S4]

## 9.2 Access patterns

| **ID**   | **Access pattern**                 | **Read method / consistency**                                                                                   |
|----------|------------------------------------|-----------------------------------------------------------------------------------------------------------------|
| **AP1**  | Caller role and ownership          | Users GetItem; strongly consistent.                                                                             |
| **AP2**  | Browse lots                        | Scan InventoryLots; eventually consistent; filter/sort in Lambda.                                               |
| **AP3**  | Browse OPEN needs                  | Scan ShelterNeeds; eventually consistent; filter in Lambda.                                                     |
| **AP4**  | Shelter’s needs                    | Query byShelter GSI; eventually consistent.                                                                     |
| **AP5**  | Volunteer’s claims                 | Query byVolunteer GSI; merge immediate POST response in client.                                                 |
| **AP6**  | Claims against a need              | Query byNeed GSI.                                                                                               |
| **AP7**  | Organizer claims/disposition queue | Scan Claims; eventually consistent.                                                                             |
| **AP8**  | Active holds for one lot           | Strongly consistent Query on ActiveReservations base table, partition lotId and sort key ≤ now+grace threshold. |
| **AP9**  | Global expiry sweep                | Strongly consistent Scan ActiveReservations with pagination; filter reapAfterMs ≤ now.                          |
| **AP10** | Lot history                        | Query InventoryEvents by lotId; sort by createdAt in application.                                               |
| **AP11** | Idempotency replay lookup          | Claims GetItem by deterministic claimId; strongly consistent.                                                   |

## 9.3 Key modeling rules

- itemType, size and cpId on InventoryLots are immutable after creation. itemType, size and shelterId on ShelterNeeds are immutable after creation. This allows compatibility checks before the transaction without a later attribute race.

- Need \`remainingQty\` is stored and transactionally maintained. \`remainingQty = requiredQty - reservedQty - inTransitQty - deliveredQty\`. It may be negative to represent over-commitment.

- ActiveReservations sort key is a fixed-width 13-digit reapAfterMs value, followed by \`#claimId\`; the numeric reapAfterMs is also stored as an attribute for the global scan filter.

- InventoryEvents eventId is deterministic for idempotent operations (for example RSV#claimId, CAN#claimId, EXP#claimId). createdAt is stored separately for chronological sorting in the application.

- Scans are accepted only because the hackathon dataset is expected to remain small (tens to a few hundred records per table). If the dataset grows materially, add query-oriented indexes rather than relying on scans.

## 9.4 Sample inventory lot

```json
{
"lotId": "lot_1001", "cpId": "cp_north", "itemType": "BLANKET",
"size": "ADULT", "condition": "GOOD", "totalQty": 40,
"availableQty": 25, "reservedQty": 15, "inTransitQty": 0,
"deliveredQty": 0, "writtenOffQty": 0,
"createdBy": "user_org1", "createdAt": "2026-12-18T09:00:00.000Z"
}
```

# 10. API contract and error model

Base path: \`/api/v1\`. All application routes require a valid Cognito JWT unless otherwise stated. API Gateway validates issuer and audience; Lambda loads the Users record and applies role and resource-ownership checks. The browser must not be trusted to supply authoritative role, cpId, shelterId, bucket values or status. [S6]

| **Method + path**                            | **Purpose**                                                         | **Authorization**                                     |
|----------------------------------------------|---------------------------------------------------------------------|-------------------------------------------------------|
| **GET /me**                                  | Current user profile and permissions.                               | Authenticated                                         |
| **GET /collection-points**                   | List active collection points.                                      | Authenticated                                         |
| **POST /collection-points**                  | Create a collection point.                                          | Organizer                                             |
| **PATCH /collection-points/{cpId}**          | Edit point metadata / active flag.                                  | Organizer                                             |
| **GET /shelters**                            | List active shelters.                                               | Authenticated                                         |
| **POST /shelters**                           | Create shelter.                                                     | Organizer                                             |
| **PATCH /shelters/{shelterId}**              | Edit shelter metadata.                                              | Organizer                                             |
| **GET /inventory-lots**                      | Browse lots with filters.                                           | Authenticated                                         |
| **POST /inventory-lots**                     | Create donation lot.                                                | Organizer or assigned CP manager                      |
| **GET /inventory-lots/{lotId}**              | Lot detail and bucket counts.                                       | Authenticated                                         |
| **POST /inventory-lots/{lotId}/adjustments** | Correct available stock or write off available units with a reason. | Organizer or assigned CP manager                      |
| **GET /shelter-needs**                       | Browse OPEN needs.                                                  | Authenticated                                         |
| **POST /shelter-needs**                      | Create need.                                                        | Coordinator for own shelter; organizer                |
| **PATCH /shelter-needs/{needId}**            | Change required quantity / priority / deadline with version.        | Owning coordinator; organizer                         |
| **POST /shelter-needs/{needId}/withdraw**    | Withdraw need.                                                      | Owning coordinator; organizer                         |
| **POST /claims**                             | Create reservation. Requires Idempotency-Key.                       | Volunteer                                             |
| **GET /claims/mine**                         | List caller’s claims.                                               | Volunteer                                             |
| **GET /claims/{claimId}**                    | Claim detail within caller’s permitted scope.                       | Claimant / organizer / related coordinator per policy |
| **GET /claims**                              | Organizer claim list and disposition queue.                         | Organizer                                             |
| **POST /claims/{claimId}/cancel**            | Cancel RESERVED claim.                                              | Claimant or organizer                                 |
| **POST /claims/{claimId}/collect**           | Mark claim collected.                                               | Claimant                                              |
| **POST /claims/{claimId}/delivery-report**   | Report delivered quantity.                                          | Claimant                                              |
| **POST /claims/{claimId}/disposition**       | Return remainder to lot or write off.                               | Organizer                                             |
| **POST /claims/{claimId}/reinstate**         | Reinstate expired claim as collected if safe.                       | Organizer; provisional                                |
| **GET /inventory-lots/{lotId}/events**       | Lot audit history.                                                  | Organizer; P1                                         |

## 10.1 Create claim request

```http
POST /api/v1/claims
Authorization: Bearer <Cognito JWT>
Idempotency-Key: 2e42d0e3-...
Content-Type: application/json
{ "lotId": "lot_1001", "needId": "need_77", "quantity": 3 }
```

## 10.2 Success response

```http
HTTP 201 Created
{
"claimId": "clm_...", "status": "RESERVED",
"lotId": "lot_1001", "needId": "need_77",
"quantity": 3, "expiresAt": "2026-12-18T13:00:00.000Z"
}
```

For an identical replay, return HTTP 200 with the stored claim and \`Idempotent-Replay: true\`. For the same idempotency key with a different canonical request hash, return 409 \`IDEMPOTENCY_KEY_REUSED\`.

## 10.3 Error model

| **HTTP** | **Code**                             | **Meaning / frontend behavior**                                                          |
|----------|--------------------------------------|------------------------------------------------------------------------------------------|
| **400**  | VALIDATION_ERROR                     | Malformed body, invalid enum, missing required field or quantity not a positive integer. |
| **401**  | UNAUTHENTICATED                      | Missing, expired or invalid JWT; prompt sign-in.                                         |
| **403**  | FORBIDDEN                            | Authenticated user lacks the required role or resource ownership.                        |
| **404**  | NOT_FOUND                            | Lot, need or claim not found, or not visible within caller scope.                        |
| **409**  | INSUFFICIENT_STOCK                   | Stock condition failed; include current availableQty where safe.                         |
| **409**  | NEED_CAPACITY_EXCEEDED / NEED_CLOSED | Need remaining capacity insufficient or need not OPEN.                                   |
| **409**  | INVALID_STATE_TRANSITION             | Claim no longer in expected state. Return current state if caller may view it.           |
| **409**  | IDEMPOTENCY_KEY_REUSED               | Same key used with a different payload.                                                  |
| **409**  | VERSION_CONFLICT                     | Need changed since editor last read it; refresh and retry.                               |
| **503**  | CONTENTION_RETRY_LATER               | Bounded retry budget exhausted; safe to retry with same idempotency key.                 |
| **429**  | RATE_LIMITED                         | API or account throttling; retry with backoff.                                           |
| **500**  | INTERNAL_ERROR                       | Unexpected error; log correlation ID, do not expose stack trace.                         |

# 11. Transactional correctness and concurrency

The claim engine is the highest-risk component and the first backend milestone. All stock-changing operations use DynamoDB TransactWriteItems. A transaction applies all its actions or none; actions may span tables in the same account and Region but may not target the same item twice. [S1]

![Claim reservation sequence](blanket_prd_assets/claim_sequence.png)

*Figure 3. A claim is accepted only after the five-item DynamoDB transaction commits.*

## 11.1 Claim pre-validation

> 1\. Validate JWT at API Gateway; load Users strongly consistently; verify role=VOLUNTEER.
>
> 2\. Validate UUID Idempotency-Key and canonical request payload.
>
> 3\. Load lot and need; verify both exist, are active/open, and immutable attributes are compatible.
>
> 4\. Load the need’s shelter and lot’s collection point from authoritative records. Do not trust client-supplied cpId or shelterId.
>
> 5\. Query ActiveReservations for this lot with ConsistentRead=true; expire each overdue hold using the expiry transaction.
>
> 6\. Attempt claim TransactWriteItems with conditional stock, capacity and uniqueness checks.

## 11.2 Claim transaction (five items)

| **\#** | **Item / action**                                    | **Condition**                       | **Effect**                                                               |
|--------|------------------------------------------------------|-------------------------------------|--------------------------------------------------------------------------|
| **1**  | InventoryLots\[L] / Update                          | availableQty \>= requested quantity | availableQty -= q; reservedQty += q.                                     |
| **2**  | ShelterNeeds\[N] / Update                           | status=OPEN and remainingQty \>= q  | remainingQty -= q; reservedQty += q.                                     |
| **3**  | Claims\[claimId] / Put                              | claimId does not exist              | Create RESERVED claim with user, lot, need, qty, requestHash, expiresAt. |
| **4**  | ActiveReservations\[lotId, reapAfter#claimId] / Put | Key does not exist                  | Create active hold row with reapAfterMs, qty, needId and expiresAt.      |
| **5**  | InventoryEvents\[lotId, RSV#claimId] / Put          | Event key does not exist            | Append RESERVATION_CREATED with actor and bucket deltas.                 |

All five operations commit or none do. Use \`ReturnValuesOnConditionCheckFailure=ALL_OLD\` where supported by the transaction action to improve conflict diagnostics. No client-side availability check can replace the transaction condition.

## 11.3 Durable idempotency

```text
claimId = "clm_" + first32hex(SHA256(userId + "CLAIM" + idempotencyKey))
requestHash = SHA256(canonicalJSON({ lotId, needId, quantity }))
```

The client creates one Idempotency-Key UUID per user action and reuses it for every retry. Before attempting the transaction, Lambda performs a strongly consistent GetItem on the deterministic claimId: if it exists, identical requestHash returns the current stored claim and a different hash returns 409. If two identical requests race before either creates the claim, the transaction Put on Claims uses attribute_not_exists(claimId); the losing request then reads the newly created claim strongly consistently and follows the same replay/hash rule. This durable record is used instead of relying solely on DynamoDB ClientRequestToken, whose documented validity window is 10 minutes. [S1]

## 11.4 Retry strategy

Retry TransactionConflict and appropriate transient throttling errors with bounded exponential backoff and full jitter. The architecture review proposes up to eight attempts, a 3-second total retry budget and delays bounded by min(400 ms, 25 ms × 2^attempt). Exhaustion returns 503 CONTENTION_RETRY_LATER, never INSUFFICIENT_STOCK. Only a confirmed conditional failure on the lot’s availableQty returns INSUFFICIENT_STOCK. Tune attempts and timeouts from actual concurrency-test results.

## 11.5 Other transition transactions

| **Operation**                  | **Atomic mutations**                                                                                                                                                          | **Key condition**                                                                                                                                       |
|--------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Cancel**                     | Claim status; lot reserved→available; need reserved decreases and remaining increases; delete hold; append event.                                                             | Claim status must be RESERVED; actor is claimant or organizer; counters cannot go below zero.                                                           |
| **Expire**                     | Same counter restoration as cancel; status EXPIRED; delete hold; append expiry event.                                                                                         | Claim status RESERVED, due time reached and hold exists.                                                                                                |
| **Collect**                    | Claim status; lot reserved→inTransit; need reserved→inTransit; delete hold; append event.                                                                                     | Claim status RESERVED and actor is claimant.                                                                                                            |
| **Delivery report**            | Claim deliveredQty/undeliveredQty; lot and need inTransit→delivered for d; append event.                                                                                      | Claim status COLLECTED; 0≤d≤q; inTransit≥d.                                                                                                             |
| **Return to lot**              | Lot inTransit→available; need inTransit decreases and remaining increases; append event; finalize claim.                                                                      | Claim DISPOSITION_PENDING; organizer only; remainder still in transit.                                                                                  |
| **Write off**                  | Lot inTransit→writtenOff; need inTransit decreases and remaining increases; append event; finalize claim.                                                                     | Claim DISPOSITION_PENDING; organizer only.                                                                                                              |
| **Reinstate**                  | Lot available→inTransit; need remaining→inTransit; EXPIRED→COLLECTED; append event.                                                                                           | Organizer only; stock and need capacity exist; otherwise 409.                                                                                           |
| **Available-stock adjustment** | For a count correction, increase/decrease totalQty and availableQty by the same signed delta; for a usable-stock write-off, move availableQty to writtenOffQty. Append event. | Organizer or assigned CP manager; reason required; availableQty cannot become negative; reserved/inTransit/delivered buckets are never edited directly. |

## 11.6 System invariants

| **ID** | **Invariant**                                                                                                                                                          | **Required test**                                                                 |
|--------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------|
| **I1** | For every lot, totalQty = available + reserved + inTransit + delivered + writtenOff; no bucket \< 0.                                                                   | Assert after every stock-changing test operation.                                 |
| **I2** | For every need, remainingQty = requiredQty - reserved - inTransit - delivered.                                                                                         | Assert after claim, cancel, expiry, collect, delivery, disposition and need edit. |
| **I3** | A lot’s reservedQty equals the sum of quantities on its RESERVED claims; ActiveReservations must match that same set one-to-one and must not be counted a second time. | Reconcile after concurrency and lifecycle tests.                                  |
| **I4** | Every ActiveReservations row maps to exactly one RESERVED claim.                                                                                                       | Check both directions in integration tests.                                       |
| **I5** | Every claim is in exactly one state and only documented transitions are possible.                                                                                      | Negative transition tests for each state.                                         |
| **I6** | A repeated idempotency key cannot create a second claim or stock deduction.                                                                                            | Retry same request before and after claim state changes.                          |

# 12. Non-functional requirements, security and privacy

| **Category**      | **Requirement**                                                                                                                                   | **Verification**                                                               |
|-------------------|---------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------|
| **Scale**         | Design for approximately 50 named users and at least 20 simultaneous claim attempts against the same lot.                                         | Load test and observe Lambda concurrency, API latency and DynamoDB throttling. |
| **Correctness**   | No overselling, negative counters, duplicated deductions or impossible state transitions.                                                         | Transaction and invariant tests; concurrency test required.                    |
| **Consistency**   | Critical stock decisions use transaction conditions and strongly consistent base-table reads where specified. Lists may be eventually consistent. | Test stale views and ensure server returns 409 rather than overselling.        |
| **Freshness**     | Frontend polls list/dashboard data every 5–10 seconds.                                                                                            | Network inspection and stale-data UX test.                                     |
| **Availability**  | Prototype availability; graceful errors for transient AWS/service failures.                                                                       | Inject timeouts/throttling and verify recoverable error responses.             |
| **Performance**   | Normal list and mutation flows should feel responsive under target scale; exact latency baseline measured during testing.                         | Record p50/p95 for core API calls; do not claim a target before measurement.   |
| **Security**      | JWT at API Gateway; role and ownership enforcement in Lambda; least-privilege IAM.                                                                | Test all role/resource boundaries using API calls, not just UI.                |
| **Privacy**       | Collect name, email and optional phone only. Phone is visible to organizer; never expose it to unrelated volunteers or shelter coordinators.      | API response and access-control tests.                                         |
| **Observability** | Structured JSON logs with requestId, actorId, operation, claimId/lotId where relevant; no passwords/JWTs/secrets in logs.                         | Inspect CloudWatch logs and alarm behavior.                                    |
| **Recovery**      | PITR is preferred only if budget permits; not a deployment gate.                                                                                  | Check current Mumbai-region pricing and account budget before enabling.        |
| **Accessibility** | Readable contrast, keyboard-accessible forms, labels, visible focus and touch-friendly controls.                                                  | Manual screen and keyboard walkthrough.                                        |

## 12.1 Security controls

- API Gateway JWT authorizer validates issuer and audience; use access-token scopes where configured and appropriate.

- Lambda reads the authenticated Cognito subject from the authorizer context and loads its Users record; the client cannot choose another actorId.

- Role checks and resource ownership checks happen on every protected operation.

- Collection-point manager checks include cpId membership in the caller’s assigned collectionPointIds.

- Shelter coordinator checks include exact shelterId ownership.

- Only organizer endpoints may assign elevated roles, write off stock, return stock to a lot or reinstate expired claims.

- Use IAM least privilege for the router and reaper functions; the router receives only required table actions, while the reaper receives only reservation/claim/lot/need/event operations.

- Never store credentials, seed passwords, AWS keys, tokens or private environment files in the public repository.

# 13. Testing and acceptance plan

## 13.1 Must-pass concurrency test

> **RELEASE BLOCKER**
>
> Starting inventory: 10 units. Launch 20 concurrent requests from 20 distinct volunteer identities, each requesting 1 unit from the same lot against a need with at least 20 units remaining. Expected result: exactly 10 successful reservations, 10 genuine INSUFFICIENT_STOCK responses, final availableQty=0 and reservedQty=10. Any 503 due to exhausted retries, duplicate deductions, negative counter or fewer than 10 successes is a test failure.

## 13.2 Test matrix

| **Test group**         | **Scenarios**                                                                                            | **Pass condition**                                                                      |
|------------------------|----------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------|
| **Inventory creation** | Valid donation lot; invalid quantity; unauthorized cpId; duplicate request.                              | Valid lot starts fully available; invalid requests rejected; no unauthorized write.     |
| **Claim basics**       | Compatible lot/need; partial quantity; quantity larger than stock; wrong item type/size; withdrawn need. | Valid reservation updates all five records atomically; invalid requests make no writes. |
| **Concurrency**        | 20 parallel 1-unit claims against 10 units.                                                              | Exactly 10 success, 10 out-of-stock; no 503 contention exhaustion.                      |
| **Idempotency**        | Same key/same body; same key/different body; retry after Lambda timeout; retry after cancellation.       | No double deduction; same payload replay; payload mismatch 409.                         |
| **State transitions**  | Cancel vs collect vs expire race; collect by another user; cancel after collect; duplicate delivery.     | Exactly one valid state transition; invalid operation 409; counters remain valid.       |
| **Expiry**             | Per-lot reap; global reaper; scan pagination; sweep race with collect/cancel; grace period.              | Each due reservation released once; active hold deleted; no stock corruption.           |
| **Needs**              | Reduce below committed; cannot reduce below delivered; stale version edit; withdraw with active claims.  | Over-commit flag appears; current claims unchanged; stale updates 409.                  |
| **Partial delivery**   | Deliver all; partial; zero; return remainder; write off remainder; missing disposition.                  | Correct bucket movement; claim cannot close before remainder resolved.                  |
| **Authorization**      | Each role attempts allowed and forbidden actions; cross-shelter / cross-point access.                    | No unauthorized reads/writes; phone privacy enforced.                                   |
| **UI / polling**       | Mobile screen, denied geolocation, stale inventory, loading/error states.                                | Readable, responsive UI; stale data never creates incorrect allocation.                 |
| **Deployment**         | Frontend, auth, API, Lambda, DynamoDB, EventBridge, logs and seed process.                               | Deployed path works; AWS components visible in console and demonstrable.                |

## 13.3 Definition of Done for a P0 feature

- Functional path implemented in the deployed environment.

- API-side role and ownership checks exist.

- Input validation and relevant error responses are implemented.

- Relevant transaction is idempotent or safely state-guarded.

- Unit and integration tests cover success, failure and concurrency implications.

- Frontend has loading, success, empty and error states.

- Feature is represented in README/demo notes where it is visible to judges.

# 14. Deployment, environments and operations

## 14.1 Repository structure (proposed)

```text
blanket-run/
apps/
web/ # React + TypeScript + Vite + Tailwind
packages/
shared/ # DTOs, enums, validation schemas
infra/ # Amplify Gen 2 or CDK backend definitions
services/
api/ # Router Lambda handlers and domain services
reaper/ # Expiry Lambda handler
scripts/
seed.ts # Reference and demo users/data
load-concurrency.ts # 20 parallel claims test
tests/
unit/
integration/
concurrency/
docs/
architecture.md
api.md
demo-script.md
.env.example
README.md
```

The exact implementation may collapse folders to reduce setup time, but API handlers, transaction-building logic, shared schemas and test utilities should remain separable enough to test. Use one Git monorepo.

## 14.2 Environment strategy

| **Environment**       | **Purpose**                                                          | **Controls**                                                                    |
|-----------------------|----------------------------------------------------------------------|---------------------------------------------------------------------------------|
| **Local**             | Frontend development, unit tests, mocked or sandbox API integration. | Use .env.local ignored by Git; no production credentials.                       |
| **Hackathon sandbox** | Shared AWS resources used by the team and demo.                      | One controlled Amplify branch or one CDK stack; seeded demo data; budget alarm. |
| **Production-like**   | Not required for hackathon submission.                               | Do not provision a second full environment unless time and budget permit.       |

## 14.3 Seed / bootstrap data (provisional U8)

Suggested demo seed: one organizer, two collection-point managers, two shelter coordinators, five normal volunteers, 20 load-test volunteers, at least two collection points, two shelters, several inventory lots and multiple shelter needs. Passwords must be injected from environment variables or created through a controlled Cognito admin process; they must never be committed to Git. Seed operations must be safe to rerun or must fail clearly on duplicate IDs.

## 14.4 Infrastructure validation spike

> 1\. Create/confirm AWS account access, region ap-south-1 and budget alert.
>
> 2\. Deploy hello Lambda and HTTP API with Cognito JWT authorizer.
>
> 3\. Call endpoint from local React app with a valid JWT and verify invalid JWT rejection.
>
> 4\. Create one DynamoDB table and prove Lambda can write/read one item.
>
> 5\. Confirm Amplify Gen 2 or CDK path and record the chosen deployment approach.
>
> 6\. If spike exceeds 30 minutes without a working route, switch to plain CDK for backend and Amplify Hosting for frontend.

## 14.5 Monitoring and cost controls

- DynamoDB on-demand capacity is the default candidate for variable hackathon traffic.

- Set AWS Budget alert before repeated deployment or load tests.

- Enable CloudWatch structured logs for router and reaper.

- Create one alarm for API Lambda errors and surface TransactionConflict count in the demo.

- PITR is optional after checking ap-south-1 price and the actual table footprint.

- Check Service Quotas for Lambda concurrency in ap-south-1 before the 20-request concurrency run.

# 15. MVP scope and implementation plan

## 15.1 Prioritized scope

| **Priority**             | **Included scope**                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
|--------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **P0 — must work**       | Authentication and roles; organizer/reference-data bootstrap; donation lot creation and controlled available-stock corrections; inventory browse; shelter needs create/edit/withdraw; compatible lot/need matching; nearest-first distance sorting; atomic reserve/cancel; idempotency; concurrency test; expiry logic and scheduled sweep; over-commitment badges; collect/deliver/partial delivery; disposition; role ownership; AWS deployment and demo-visible AWS proof. |
| **P1 — if time permits** | Inventory event history UI; map polish; durable notification inbox; improved organizer analytics; redirect remainder to another need; better visual polish.                                                                                                                                                                                                                                                                                                                   |
| **P2 — later**           | SMS/email, photo proof, route optimization, multi-volunteer deliveries, multi-tenant organizations, advanced analytics.                                                                                                                                                                                                                                                                                                                                                       |

## 15.2 Recommended work order

| **Milestone**                     | **Work**                                                                                                        | **Exit criteria**                                                                      |
|-----------------------------------|-----------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------|
| **M0 — infrastructure spike**     | AWS region/account, Amplify/CDK decision, Cognito, HTTP API, one Lambda, one DynamoDB table.                    | Authenticated endpoint works and one item can be written/read.                         |
| **M1 — data and claim core**      | Tables, shared validation schemas, claim transaction, idempotency, cancellation, test harness.                  | 20-vs-10 concurrency test passes with invariant reconciliation.                        |
| **M2 — lifecycle and expiry**     | Collect, delivery report, disposition, ActiveReservations, per-lot reap, EventBridge sweep, need edit/withdraw. | All state transitions and bucket invariants pass integration tests.                    |
| **M3 — role workflows and UI**    | Role dashboards, lot/need browse and forms, claims, polling, over-commitment display, location view.            | Seeded donation-to-delivery path works on mobile and desktop.                          |
| **M4 — hardening and submission** | Authorization tests, README, architecture docs, demo data, three-minute video, public repo and writeup.         | All P0 acceptance criteria pass; links work signed out; submission timestamp verified. |

## 15.3 Suggested three-person team split (provisional U9)

| **Owner**    | **Primary responsibility**                                                                                   | **Shared responsibilities**                             |
|--------------|--------------------------------------------------------------------------------------------------------------|---------------------------------------------------------|
| **Member A** | AWS infrastructure, Cognito/API setup, DynamoDB schema, claim engine, expiry and transactions.               | Pair on critical correctness review and deployment.     |
| **Member B** | React screens, responsive layout, auth integration, inventory/need/claim UI, polling and map.                | Integrate against API contracts; test mobile usability. |
| **Member C** | Seed/bootstrap script, test suite and concurrency runner, README, architecture docs, demo video and writeup. | Support frontend/backend integration and final QA.      |

*This is a proposed split, not a confirmed assignment. All three members should review the core inventory invariants and the three-minute demo before submission.*

# 16. Hackathon demo and submission readiness

The submitted demo video must be no longer than three minutes and must visibly demonstrate real AWS usage. The project is judged from submitted materials; there is no live demo to fill gaps. [S1–S2]

## 16.1 Three-minute demo storyboard

| **Time**      | **On-screen action**                                                                                                                | **What it proves**                                       |
|---------------|-------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------|
| **0:00–0:15** | Show the problem and the volunteer organization dashboard.                                                                          | Clear problem framing and product purpose.               |
| **0:15–0:40** | Organizer/manager adds a donation lot; show blankets/jackets and quantity.                                                          | Inventory capture works.                                 |
| **0:40–1:00** | Shelter coordinator creates a need; volunteer browses compatible stock and nearby locations.                                        | Two sides of the workflow are connected.                 |
| **1:00–1:35** | Two volunteer sessions attempt to claim the same stock; run 20 parallel requests against a 10-unit lot.                             | Atomic claim protection and concurrency test outcome.    |
| **1:35–2:05** | Show DynamoDB lot/claim state, API/Lambda logs and the successful/rejected results.                                                 | AWS is genuinely used and visible.                       |
| **2:05–2:35** | Reduce shelter need after a claim; show over-commitment flag; progress a claim through collection and partial delivery/disposition. | Changing needs and end-to-end operational correctness.   |
| **2:35–3:00** | Close on impact metrics, architecture and repository URL.                                                                           | Product value, AWS role and implementation transparency. |

## 16.2 Submission checklist

- Public GitHub repository with README, setup instructions, architecture, stack and known limitations.

- Git history reflects actual development after the event opening; do not rewrite or fabricate timestamps.

- All third-party assets, libraries and starter code are credited with compatible licences.

- AI coding tools used are listed accurately (currently reported: ChatGPT and Claude; update if other tools are used).

- YouTube demo is public or unlisted, under three minutes, and opens in a signed-out browser.

- Short writeup explains the problem, what was built, how AWS is used and which AI tools were used.

- Submit once per team on the Winter Hacks submission form before its displayed deadline.

- Check team accounts and AWS Builder Center verification individually; do not assume one member’s status covers the team.

> **DEADLINE CONTROL**
>
> The Winter Hacks page lists 17–20 December 2026 and a midnight close on December 20. The precise submission-form timestamp must be checked directly. Use December 19 evening as the team’s internal cutoff until the organizer/form confirms the exact closing instant.

# 17. Assumptions, open decisions and risks

The architecture review lists U1–U12 as open. To make this PRD actionable without inventing facts, U1–U9 are adopted below as provisional working defaults. The owner should confirm them before implementation is considered final. U10–U12 are factual checks and remain unresolved.

| **ID**  | **Provisional default used by this PRD**                                                                                                                           | **Status / owner action**                                                                            |
|---------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------|
| **U1**  | Volunteer reports delivered quantity and claim state updates immediately. Shelter coordinator receipt confirmation is non-blocking; mismatch flags organizer.      | Provisional; product owner to confirm.                                                               |
| **U2**  | 10-minute grace after the 3-hour hold. Reaper releases only at expiresAt + 10 minutes.                                                                             | Provisional; product owner to confirm.                                                               |
| **U3**  | EventBridge expiry sweep is P0 at one-minute interval.                                                                                                             | Provisional; confirm after deployment spike.                                                         |
| **U4**  | P0 organizer Reinstate action moves EXPIRED to COLLECTED only if lot stock and need capacity remain. Otherwise return 409 and resolve competing reservation first. | Provisional; organizer workflow to confirm.                                                          |
| **U5**  | Withdraw sets WITHDRAWN, blocks new claims and flags existing commitments; existing claims remain unchanged.                                                       | Provisional; shelter workflow to confirm.                                                            |
| **U6**  | One API router Lambda and one reaper Lambda.                                                                                                                       | Provisional; infrastructure owner to confirm.                                                        |
| **U7**  | Amplify Gen 2 candidate; fallback is CDK backend + Amplify Hosting. Gen 3 is not selected for this MVP pending the custom-resource spike.                          | Provisional; validate through 30-minute spike. Current AWS docs also promote Gen 3 for new web apps. |
| **U8**  | Seed: one organizer, two CP managers, two coordinators, five volunteers and 20 load-test volunteers; credentials from environment variables.                       | Provisional; verify seed script and account setup.                                                   |
| **U9**  | Member A infrastructure/claim engine; Member B frontend; Member C seed/tests/docs/demo.                                                                            | Proposed team split; team must assign named owners.                                                  |
| **U10** | Other two team members’ graduation years, account registration and AWS Builder Center verification are unknown.                                                    | Team captain to verify individually; do not infer.                                                   |
| **U11** | AWS credit balance, Free Tier program, Lambda concurrent-execution quota and budget alarm are unknown.                                                             | AWS account owner to check Billing, Credits, Service Quotas and Budgets.                             |
| **U12** | Exact deadline timestamp printed on submission form is unknown in the supplied review.                                                                             | Team captain to verify on submission form / organizer announcement.                                  |

## 17.1 Technical risks and mitigations

| **Risk**                                   | **Impact**                                                    | **Mitigation / trigger**                                                                                                              |
|--------------------------------------------|---------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------|
| **Transaction contention on hot lot**      | Some valid requests may exhaust retry budget.                 | Bounded jittered retry; concurrency test must reach 10 successes; observe TransactionConflict metric.                                 |
| **Expiry race with physical pickup**       | System may release stock after volunteer physically collects. | 10-minute grace, expiry warnings, first-transition-wins rule and organizer reinstatement/correction.                                  |
| **Over-commitment after shelter edit**     | Need commitments exceed new required quantity.                | Negative remainingQty and visible flags; preserve claims; block new claims; organizer decision.                                       |
| **Amplify/CDK integration delay**          | Deployment work consumes hackathon time.                      | 30-minute spike with clear fallback to CDK + Amplify Hosting.                                                                         |
| **Scan-based browse costs / latency grow** | List screens degrade as data grows.                           | Accept scans only at small demo scale; add query-oriented indexes if tables exceed roughly 1,000 records or latency becomes material. |
| **AWS budget / quota surprises**           | Deployment or load test may be blocked or incur cost.         | Budget alert before deployment; check account credits and Lambda concurrency quota; stop optional infrastructure.                     |
| **Team ownership unclear**                 | Integration bottlenecks and duplicated work.                  | Confirm U9 ownership and API contracts before parallel implementation.                                                                |
| **Deadline ambiguity**                     | Submission could close earlier than assumed.                  | Verify exact form timestamp and set internal cutoff no later than Dec 19 evening.                                                     |
| **Seed credentials exposed**               | Account compromise or demo abuse.                             | Use environment variables and disposable demo users; never commit secrets.                                                            |

# 18. Appendix: field glossary and external references

## 18.1 Glossary

| **Term**                 | **Meaning**                                                                                    |
|--------------------------|------------------------------------------------------------------------------------------------|
| **Available quantity**   | Units physically recorded at a collection point and not reserved.                              |
| **Reserved quantity**    | Units committed to a RESERVED claim but not yet collected.                                     |
| **In-transit quantity**  | Units collected by the volunteer but not yet delivered or dispositioned.                       |
| **Delivered quantity**   | Units reported as delivered to the shelter.                                                    |
| **Written-off quantity** | Units removed from usable inventory because of loss/damage or other approved reason.           |
| **Committed quantity**   | Reserved + in-transit + delivered quantities counted against a shelter need.                   |
| **Remaining quantity**   | Required quantity minus committed quantity; can be negative to indicate over-commitment.       |
| **Idempotency key**      | Client-generated UUID reused for retries of one user action to prevent duplicate effects.      |
| **Reap time**            | expiresAt plus configured grace period; after this timestamp, a RESERVED claim can be expired. |
| **P0/P1/P2**             | Required MVP / desirable if time permits / future enhancement.                                 |

## 18.2 Authoritative and technical references (recheck before deployment)

[S1] Winter Hacks overview: https://www.wemakedevs.org/aws/winter

[S2] Bharat Builds Tour rules: https://www.wemakedevs.org/aws/rules

[S3] DynamoDB TransactWriteItems API: https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_TransactWriteItems.html

[S4] DynamoDB read consistency and GSI behavior: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html

[S5] DynamoDB Scan and pagination: https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Scan.html

[S6] API Gateway HTTP API JWT authorizer: https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html

[S7] Amplify Gen 2 HTTP API setup: https://docs.amplify.aws/react/build-a-backend/add-aws-services/rest-api/set-up-http-api/

[S8] Amplify documentation / current generation guidance: https://docs.amplify.aws/

[S9] Amplify Gen 2 FAQ and generation guidance: https://docs.amplify.aws/nextjs/how-amplify-works/faq/

[S10] EventBridge scheduled rules and minimum precision: https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-create-rule-schedule.html
