# API Endpoints - Dump.do

## Base URL
```
Development: http://localhost:3000
Production: https://api.dump.do
```

## Authentication
All endpoints except `/api/auth/*` and `/api/stripe/webhook` require authentication.

**Headers:**
```
Cookie: connect.sid=<session-id>
```

## Endpoints

---

### 🔐 Authentication

#### `GET /api/auth/login`
Redirects to Replit OAuth login page.

**Query Parameters:**
- `provider` (optional): `google`, `github`, `apple`, `x`, `email`

**Response:**
```
302 Redirect to Replit OAuth
```

---

#### `GET /api/auth/callback`
OAuth callback handler. Called by Replit after successful authentication.

**Response:**
```
302 Redirect to /home (or /error on failure)
```

---

#### `GET /api/auth/logout`
Destroys user session.

**Response:**
```json
{
  "success": true
}
```

---

#### `GET /api/user`
Get current authenticated user.

**Response:**
```json
{
  "id": "replit_user_123",
  "email": "user@example.com",
  "firstName": "John",
  "lastName": "Doe",
  "profileImageUrl": "https://...",
  "subscriptionStatus": "active",
  "currentPeriodEnd": "2024-02-01T00:00:00Z",
  "trialEndsAt": null,
  "createdAt": "2024-01-01T00:00:00Z"
}
```

**Errors:**
- `401 Unauthorized` - Not logged in

---

### 📝 Dumps

#### `POST /api/dump`
Process a new dump with AI.

**Rate Limit:** 10 requests / minute

**Request Body:**
```json
{
  "content": "I need to fix the authentication bug in the login page",
  "energyLevel": "MEDIUM"
}
```

**Response:**
```json
{
  "id": 123,
  "userId": "replit_user_123",
  "content": "I need to fix the authentication bug...",
  "energyLevel": "MEDIUM",
  "processedAction": "Debug the login authentication flow: check token validation, session storage, and error handling",
  "actionPath": "structural",
  "duration": 30,
  "completed": false,
  "safetyFlagged": false,
  "createdAt": "2024-01-21T10:00:00Z"
}
```

**Errors:**
- `400 Bad Request` - Invalid input
  ```json
  {
    "error": "Content is required and must be between 10-1000 characters"
  }
  ```
- `403 Forbidden` - Daily limit reached (free tier)
  ```json
  {
    "error": "Daily limit reached (5/5 dumps). Upgrade to Pro for unlimited dumps.",
    "limit": 5,
    "used": 5
  }
  ```
- `429 Too Many Requests` - Rate limit exceeded
  ```json
  {
    "error": "Rate limit exceeded. Try again in 30 seconds."
  }
  ```
- `451 Unavailable For Legal Reasons` - Content flagged
  ```json
  {
    "error": "Content flagged for safety review",
    "safetyFlagged": true
  }
  ```

---

#### `GET /api/dumps`
Get user's dump history.

**Query Parameters:**
- `limit` (optional): Max results, default 50, max 100
- `offset` (optional): Pagination offset, default 0
- `completed` (optional): Filter by completion status (`true`/`false`)

**Response:**
```json
{
  "dumps": [
    {
      "id": 123,
      "content": "Fix auth bug",
      "energyLevel": "MEDIUM",
      "processedAction": "Debug the login...",
      "actionPath": "structural",
      "duration": 30,
      "completed": true,
      "createdAt": "2024-01-21T10:00:00Z"
    }
  ],
  "total": 150,
  "limit": 50,
  "offset": 0
}
```

**Errors:**
- `401 Unauthorized` - Not logged in

---

#### `PATCH /api/dumps/:id/complete`
Mark a dump as completed.

**Request Body:**
```json
{
  "completed": true
}
```

**Response:**
```json
{
  "id": 123,
  "completed": true,
  "updatedAt": "2024-01-21T10:30:00Z"
}
```

**Errors:**
- `404 Not Found` - Dump not found or not owned by user

---

#### `DELETE /api/dumps/:id`
Soft delete a dump (sets `deletedAt`).

**Response:**
```json
{
  "success": true,
  "deletedAt": "2024-01-21T11:00:00Z"
}
```

**Errors:**
- `404 Not Found` - Dump not found or not owned by user

---

#### `GET /api/usage`
Get user's daily dump usage.

**Response:**
```json
{
  "used": 3,
  "limit": 5,
  "unlimited": false,
  "resetsAt": "2024-01-22T00:00:00Z"
}
```

For Pro users:
```json
{
  "used": 47,
  "limit": null,
  "unlimited": true,
  "resetsAt": null
}
```

---

### 💳 Stripe

#### `POST /api/stripe/create-checkout`
Create Stripe Checkout session for subscription.

**Request Body:**
```json
{
  "priceId": "price_monthly",
  "interval": "month" // or "year"
}
```

**Response:**
```json
{
  "url": "https://checkout.stripe.com/pay/cs_test_..."
}
```

**Errors:**
- `400 Bad Request` - Invalid price ID
- `409 Conflict` - User already has active subscription

---

#### `POST /api/stripe/create-portal`
Create Stripe Customer Portal session for managing subscription.

**Response:**
```json
{
  "url": "https://billing.stripe.com/session/..."
}
```

**Errors:**
- `404 Not Found` - User doesn't have Stripe customer ID

---

#### `POST /api/stripe/webhook`
Handle Stripe webhook events.

**Rate Limit:** None (no rate limit)

**Headers:**
```
Stripe-Signature: t=xxx,v1=xxx
```

**Events Handled:**
- `checkout.session.completed` - Initial subscription created
- `customer.subscription.created` - Subscription activated
- `customer.subscription.updated` - Status changed (trial → active)
- `customer.subscription.deleted` - Subscription canceled
- `invoice.payment_failed` - Payment issue

**Response:**
```json
{
  "received": true
}
```

**Errors:**
- `400 Bad Request` - Invalid signature
- `409 Conflict` - Event already processed (idempotent)

---

### 📊 Export (Pro Only)

#### `GET /api/export/markdown`
Export all dumps as Markdown.

**Query Parameters:**
- `startDate` (optional): ISO8601 date
- `endDate` (optional): ISO8601 date

**Response:**
```
Content-Type: text/markdown
Content-Disposition: attachment; filename="dumps-2024-01-21.md"

# Dump History

## 2024-01-21

### 10:00 AM - Fix auth bug [MEDIUM]
**Action:** Debug the login authentication flow...
**Type:** Structural (30 min)
**Status:** ✅ Completed

---
```

**Errors:**
- `403 Forbidden` - Free tier user
  ```json
  {
    "error": "Export feature requires Pro subscription"
  }
  ```

---

### 🏥 Health & Metrics

#### `GET /health`
Service health check (public, no auth).

**Response:**
```json
{
  "status": "healthy",
  "database": "connected",
  "uptime": 12345,
  "version": "1.0.0",
  "timestamp": "2024-01-21T10:00:00Z"
}
```

---

#### `GET /api/stats` (Admin only)
System-wide statistics.

**Response:**
```json
{
  "users": {
    "total": 1500,
    "free": 1200,
    "pro": 300,
    "trialing": 50
  },
  "dumps": {
    "today": 4500,
    "thisWeek": 28000,
    "thisMonth": 120000
  },
  "revenue": {
    "mrr": 2997,
    "arr": 35964
  }
}
```

---

## Rate Limiting Details

### Implementation
Uses `express-rate-limit` with PostgreSQL store for distributed rate limiting.

### Limits by Route

| Route | Max Requests | Window | By |
|-------|-------------|--------|-----|
| `/api/dump` | 10 | 1 minute | User ID |
| `/api/auth/*` | 20 | 15 minutes | IP |
| `/api/*` (general) | 100 | 1 minute | IP |
| `/api/stripe/webhook` | None | - | - |

### Hierarchy
Specific limits are checked **before** general limit:
1. Check `/api/dump` limit (10/min) ✓
2. If passed, check general `/api/*` limit (100/min) ✓
3. If both pass, allow request

### Headers
Rate limit info included in all responses:
```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 7
X-RateLimit-Reset: 1705838400
```

### Bypass
Stripe webhooks bypass all rate limiting (critical for payments).

---

## Error Responses

All errors follow this format:

```json
{
  "error": "Human-readable error message",
  "code": "SNAKE_CASE_ERROR_CODE",
  "details": {} // Optional additional context
}
```

### Common Error Codes

| Code | HTTP Status | Meaning |
|------|------------|---------|
| `UNAUTHORIZED` | 401 | Not logged in |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource doesn't exist |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |
| `DAILY_LIMIT_REACHED` | 403 | Free tier daily limit |
| `VALIDATION_ERROR` | 400 | Invalid input |
| `SAFETY_FLAGGED` | 451 | Content moderation |
| `INTERNAL_ERROR` | 500 | Server error |

---

## Testing Endpoints

Use `curl` examples:

```bash
# Login (redirects to browser)
curl -L http://localhost:3000/api/auth/login

# Get current user (with session cookie)
curl -b cookies.txt http://localhost:3000/api/user

# Create dump
curl -X POST http://localhost:3000/api/dump \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "content": "Fix the navbar responsive design",
    "energyLevel": "LOW"
  }'

# Get usage
curl -b cookies.txt http://localhost:3000/api/usage

# Complete dump
curl -X PATCH http://localhost:3000/api/dumps/123/complete \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{"completed": true}'
```

---

## WebSocket (Future)

*Planned for real-time updates:*

```javascript
// Connect to WebSocket
const ws = new WebSocket('wss://api.dump.do/ws');

// Events
ws.on('dump.processing', (data) => {
  // AI is processing dump
});

ws.on('dump.completed', (data) => {
  // Dump processing finished
});

ws.on('usage.updated', (data) => {
  // Daily usage changed
});
```
