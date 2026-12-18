# Blanket Run - API Contract

Base path: `/api/v1`

All application routes require a valid Cognito JWT unless otherwise noted.

## Authentication

### Sign Up / Sign In
Uses Cognito User Pool email/password authentication. See Cognito documentation for details.

### Authorization
Lambda loads the authenticated Cognito `sub` from authorizer context and fetches the Users record. All operations check role and resource ownership server-side.

## Endpoints

### GET /me
**Purpose**: Get current user profile and permissions

**Authorization**: Authenticated

**Response**:
```json
{
  "success": true,
  "data": {
    "userId": "cognito-sub",
    "email": "user@example.com",
    "name": "John Doe",
    "role": "VOLUNTEER",
    "shieldId": null,
    "collectionPointIds": []
  }
}
```

---

### GET /collection-points
**Purpose**: List active collection points

**Authorization**: Authenticated

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "cpId": "cp_001",
      "name": "North Collection Center",
      "address": "123 Main St, Mumbai",
      "lat": 19.0760,
      "lng": 72.8777,
      "active": true
    }
  ]
}
```

---

### POST /collection-points
**Purpose**: Create a new collection point

**Authorization**: Organizer only

**Request Body**:
```json
{
  "name": "West Collection Center",
  "address": "456 West Ave",
  "lat": 19.0000,
  "lng": 72.8000
}
```

**Response**: `201 Created`

---

### GET /shelters
**Purpose**: List active shelters

**Authorization**: Authenticated
```json
{
  "success": true,
  "data": [
    {
      "shelterId": "shelter_001",
      "name": "North Shelter",
      "address": "789 Shelter Rd",
      "lat": 19.1000,
      "lng": 72.9000,
      "active": true
    }
  ]
}
```

---

### POST /shelters
**Purpose**: Create a new shelter

**Authorization**: Organizer only

---

### GET /inventory-lots
**Purpose**: Browse lots with filters

**Authorization**: Authenticated

**Query Parameters**:
- `itemType` (optional): BLANKET or JACKET
- `size` (optional): ADULT or CHILD
- `condition` (optional): NEW, GOOD, FAIR, DAMAGED
- `availableOnly` (optional): true

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "lotId": "lot_001",
      "cpId": "cp_001",
      "itemType": "BLANKET",
      "size": "ADULT",
      "condition": "GOOD",
      "totalQty": 40,
      "availableQty": 25,
      "reservedQty": 15,
      "lat": 19.0760,
      "lng": 72.8777,
      "lastUpdated": "2026-12-18T10:00:00Z"
    }
  ]
}
```

---

### POST /inventory-lots
**Purpose**: Create a new inventory lot

**Authorization**: Organizer or CP manager with access to `cpId`

**Request Body**:
```json
{
  "cpId": "cp_001",
  "itemType": "BLANKET",
  "size": "ADULT",
  "condition": "GOOD",
  "totalQty": 30
}
```

**Response**: `201 Created`

---

### GET /inventory-lots/{lotId}
**Purpose**: Get lot detail and bucket counts

**Authorization**: Authenticated

---

### POST /inventory-lots/{lotId}/adjustments
**Purpose**: Correct available stock or write off

**Authorization**: Organizer or CP manager with access to lot's cpId

**Request Body**:
```json
{
  "delta": -5,  // Positive or negative change
  "reason": "Donation confirmed"
}
```

---

### GET /shelter-needs
**Purpose**: Browse OPEN needs

**Authorization**: Authenticated

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "needId": "need_001",
      "shelterId": "shelter_001",
      "itemType": "BLANKET",
      "size": "ADULT",
      "requiredQty": 25,
      "remainingQty": 10,
      "reservedQty": 15,
      "inTransitQty": 0,
      "deliveredQty": 0,
      "priority": 1,
      "status": "OPEN",
      "overCommitted": false
    }
  ]
}
```

---

### POST /shelter-needs
**Purpose**: Create a shelter need

**Authorization**: Shelter coordinator (for own shelter) or Organizer

---

### PATCH /shelter-needs/{needId}
**Purpose**: Edit need (quantity, priority, deadline)

**Authorization**: Shelter coordinator or Organizer

**Request Body**:
```json
{
  "requiredQty": 30,
  "priority": 2,
  "deadline": "2026-12-25T00:00:00Z",
  "version": 1
}
```

---

### POST /shelter-needs/{needId}/withdraw
**Purpose**: Withdraw a need

**Authorization**: Shelter coordinator or Organizer

---

### POST /claims
**Purpose**: Create a reservation (claim)

**Authorization**: Volunteer only

**Headers**:
```
Idempotency-Key: <UUID>
Content-Type: application/json
```

**Request Body**:
```json
{
  "lotId": "lot_001",
  "needId": "need_001",
  "quantity": 3
}
```

**Success Response (201 Created)**:
```json
{
  "success": true,
  "data": {
    "claimId": "clm_abc123...",
    "status": "RESERVED",
    "lotId": "lot_001",
    "needId": "need_001",
    "quantity": 3,
    "expiresAt": "2026-12-18T13:00:00Z"
  },
  "meta": {
    "timestamp": "2026-12-18T10:00:00Z",
    "requestId": "req_123"
  }
}
```

**Idempotency Replay (200 OK with header)**:
```
Idempotent-Replay: true
```

---

### GET /claims/mine
**Purpose**: List the calling volunteer's claims

**Authorization**: Volunteer only

---

### GET /claims/{claimId}
**Purpose**: Get claim details

**Authorization**: Claimant, Organizer, or shelter coordinator (for related claims)

---

### GET /claims
**Purpose**: Organizer claim and disposition queue

**Authorization**: Organizer only

---

### POST /claims/{claimId}/cancel
**Purpose**: Cancel a RESERVED claim

**Authorization**: Claimant or Organizer

---

### POST /claims/{claimId}/collect
**Purpose**: Mark claim as COLLECTED

**Authorization**: Claimant only

---

### POST /claims/{claimId}/delivery-report
**Purpose**: Report delivered quantity

**Authorization**: Claimant only

**Request Body**:
```json
{
  "deliveredQuantity": 3
}
```

---

### POST /claims/{claimId}/disposition
**Purpose**: Return remainder to lot or write off

**Authorization**: Organizer only

**Request Body**:
```json
{
  "disposition": "RETURN_TO_LOT"  // or "WRITE_OFF"
}
```

---

### POST /claims/{claimId}/reinstate
**Purpose**: Reinstate expired claim as collected (if stock available)

**Authorization**: Organizer only

---

### GET /inventory-lots/{lotId}/events
**Purpose**: Get lot audit history

**Authorization**: Organizer only

---

### PATCH /users/{userId}/role
**Purpose**: Assign role to user

**Authorization**: Organizer only

**Request Body**:
```json
{
  "role": "CP_MANAGER",
  "collectionPointIds": ["cp_001", "cp_002"]
}
```

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "correlationId": "req_123",
    "details": {
      // Optional additional details
    }
  }
}
```

### HTTP Status Codes & Error Codes

| HTTP | Code | Meaning |
|------|------|---------|
| 400 | VALIDATION_ERROR | Malformed request, invalid field |
| 401 | UNAUTHENTICATED | Missing/invalid JWT |
| 403 | FORBIDDEN | Wrong role or resource ownership |
| 404 | NOT_FOUND | Resource not found or not accessible |
| 409 | INSUFFICIENT_STOCK | AvailableQty < requested quantity |
| 409 | NEED_CAPACITY_EXCEEDED | Need remainingQty < requested |
| 409 | NEED_CLOSED | Need status is not OPEN |
| 409 | INVALID_STATE_TRANSITION | Claim in wrong state for action |
| 409 | IDEMPOTENCY_KEY_REUSED | Same key used with different payload |
| 409 | VERSION_CONFLICT | Stale need version |
| 503 | CONTENTION_RETRY_LATER | Transient contention, retry |
| 429 | RATE_LIMITED | API throttling |
| 500 | INTERNAL_ERROR | Unexpected server error |

## Idempotency

All mutation operations support idempotency keys via the `Idempotency-Key` header.

```
Idempotency-Key: <UUID>
```

- Same key + same payload = 200 with existing resource (header `Idempotent-Replay: true`)
- Same key + different payload = 409 IDEMPOTENCY_KEY_REUSED
- Key is valid for the lifetime of the resource

## Rate Limiting

- Per-user limit: 100 requests/minute
- Per-API limit: 1000 requests/minute
- Exceeded requests return 429

## CORS

Default CORS headers:
```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET,POST,PATCH,DELETE,OPTIONS
Access-Control-Allow-Headers: Authorization,Content-Type,Idempotency-Key
```