# Dump.do - Complete Technical Architecture

> Transform overwhelming thoughts into clear, actionable next steps with AI-powered productivity assistance.

## 📋 Overview

This repository contains the complete technical architecture and specifications for **Dump.do**, a productivity web application that uses GPT-4 to convert "brain dumps" into structured, time-bounded action items.

### Key Features
- 🧠 **Brain Dump Processing**: AI converts vague thoughts into concrete actions
- ⚡ **Energy-Based Planning**: Actions tailored to user's current energy level
- ⏱️ **Smart Time Allocation**: 5-45 minute action blocks
- 📊 **Progress Tracking**: Complete history with analytics
- 💳 **Freemium Model**: 5 free dumps/day, unlimited Pro subscription
- 📱 **PWA + TWA**: Progressive Web App + Trusted Web Activity for Android

---

## 🏗️ Architecture

### Stack
- **Frontend**: React 18 + TypeScript + Vite + shadcn/ui
- **Backend**: Express.js 5 + Node.js 20
- **Database**: PostgreSQL (Neon) + Drizzle ORM
- **Auth**: Replit OIDC (Google, GitHub, Apple, X, Email)
- **AI**: OpenAI GPT-4 + Moderation API
- **Payments**: Stripe (Checkout + Webhooks)

### Documentation Structure

```
dump-do/
├── README.md                    # This file
├── ARCHITECTURE.md              # Complete system architecture
├── database/
│   ├── schema.ts                # Drizzle ORM schema with corrections
│   └── migrations.md            # Migration strategy & SQL
├── api/
│   └── endpoints.md             # All API routes with examples
├── security/
│   └── rate-limiting.ts         # Rate limit configuration
├── ai/
│   └── prompts.ts               # GPT-4 prompts & processing logic
├── stripe/
│   └── integration.ts           # Stripe webhooks with idempotency
├── pwa/
│   ├── manifest.json            # PWA manifest
│   ├── service-worker.js        # Caching strategy
│   └── TWA_SETUP.md             # Android app setup guide
└── jobs/
    └── cleanup-jobs.ts          # Background maintenance tasks
```

---

## ✅ Key Improvements Over Initial Spec

### 1. Database Schema Enhancements
- ✅ Added `currentPeriodEnd` and `trialEndsAt` to `users` table
- ✅ Added `deletedAt` to `dumps` table (soft delete for free tier)
- ✅ Created `stripe_events` table for webhook idempotency
- ✅ Composite indexes for performance (`dumps(userId, createdAt)`)

### 2. Rate Limiting Refinements
- ✅ Sliding window implementation (not fixed)
- ✅ Separate limits for free vs Pro users (10/min vs 30/min)
- ✅ Hierarchical rate limiting (specific → general)
- ✅ Redis-based distributed rate limiting

### 3. AI Processing
- ✅ Detailed system prompts with examples
- ✅ Fallback actions if OpenAI API fails
- ✅ Content moderation with OpenAI Moderation API
- ✅ Duration enforcement based on action path

### 4. Stripe Integration
- ✅ Idempotency via `stripe_events` table
- ✅ 7-day trial period handling
- ✅ Webhook signature verification
- ✅ Subscription sync job (catch missed webhooks)

### 5. PWA/TWA Implementation
- ✅ Complete service worker with caching strategies
- ✅ Offline support with IndexedDB
- ✅ Background sync for offline dumps
- ✅ TWA setup guide with Bubblewrap
- ✅ Digital Asset Links configuration

### 6. Cleanup Jobs
- ✅ Expired sessions cleanup (hourly)
- ✅ Free tier 7-day history enforcement (daily)
- ✅ Hard delete after 90 days (weekly)
- ✅ Stripe events cleanup (30-day retention)
- ✅ Subscription status sync (daily)
- ✅ Database statistics update (daily)

---

## 🚀 Quick Start

### Prerequisites
```bash
node >= 20.x
npm >= 10.x
PostgreSQL 15+ (or Neon account)
```

### Installation
```bash
# Clone repository
git clone https://github.com/your-org/dump-do.git
cd dump-do

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env
# Edit .env with your credentials

# Run migrations
npm run db:push

# Start development server
npm run dev
```

### Environment Variables
```bash
# Database
DATABASE_URL=postgresql://user:password@host/db
DATABASE_SSL=true

# Auth (Replit OIDC)
SESSION_SECRET=xxx
REPLIT_CLIENT_ID=xxx
REPLIT_CLIENT_SECRET=xxx

# OpenAI
OPENAI_API_KEY=sk-xxx

# Stripe
STRIPE_SECRET_KEY=sk_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_ID_MONTHLY=price_xxx
STRIPE_PRICE_ID_YEARLY=price_xxx

# Redis (for rate limiting)
REDIS_URL=redis://localhost:6379

# App
NODE_ENV=development
PORT=3000
FRONTEND_URL=http://localhost:5173
```

---

## 📊 Database Schema

### Users Table
```sql
CREATE TABLE users (
  id VARCHAR(255) PRIMARY KEY,              -- Replit user ID
  email VARCHAR(255) NOT NULL UNIQUE,
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  profile_image_url VARCHAR(512),
  stripe_customer_id VARCHAR(255) UNIQUE,
  subscription_status VARCHAR(50),          -- active|canceled|past_due|trialing
  subscription_price_id VARCHAR(255),
  current_period_end TIMESTAMP,             -- ✅ NEW
  trial_ends_at TIMESTAMP,                  -- ✅ NEW
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### Dumps Table
```sql
CREATE TABLE dumps (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(255) REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  energy_level VARCHAR(10) NOT NULL,        -- LOW|MEDIUM|HIGH
  processed_action TEXT,
  action_path VARCHAR(20),                  -- quick_win|structural|delegate
  duration INTEGER,                         -- minutes
  completed BOOLEAN DEFAULT FALSE,
  safety_flagged BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMP,                     -- ✅ NEW (soft delete)
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ✅ NEW: Composite index for performance
CREATE INDEX dumps_user_created_idx ON dumps(user_id, created_at DESC);
CREATE INDEX dumps_user_active_idx ON dumps(user_id, deleted_at);
```

### Stripe Events Table (✅ NEW)
```sql
CREATE TABLE stripe_events (
  id VARCHAR(255) PRIMARY KEY,              -- Stripe event ID
  type VARCHAR(100) NOT NULL,
  data JSON NOT NULL,
  processed_at TIMESTAMP DEFAULT NOW()
);
```

---

## 🔐 Security & Rate Limiting

### Rate Limits
| Endpoint | Free Tier | Pro Tier | Window |
|----------|-----------|----------|--------|
| `/api/dump` | 10/min | 30/min | 1 minute |
| `/api/auth/*` | 20/15min | 20/15min | 15 minutes |
| `/api/*` (general) | 100/min | 100/min | 1 minute |

### Daily Limits
- **Free**: 5 dumps/day, 7-day history
- **Pro**: Unlimited dumps, unlimited history

### Content Moderation
1. OpenAI Moderation API (primary)
2. Keyword filtering (fallback)
3. `safety_flagged` column in dumps table

---

## 💰 Pricing

| Plan | Price | Features |
|------|-------|----------|
| **Free** | $0 | 5 dumps/day, 7-day history |
| **Pro (Monthly)** | $9.99/mo | Unlimited dumps, full history, export |
| **Pro (Annual)** | $79.99/yr | All Pro features + 2 months free |

**Trial**: 7 days free for Pro plans

---

## 🔄 API Endpoints

### Authentication
- `GET /api/auth/login` - OAuth redirect
- `GET /api/auth/callback` - OAuth callback
- `GET /api/auth/logout` - Destroy session
- `GET /api/user` - Current user

### Dumps
- `POST /api/dump` - Process new dump
- `GET /api/dumps` - Get history
- `PATCH /api/dumps/:id/complete` - Mark completed
- `DELETE /api/dumps/:id` - Soft delete
- `GET /api/usage` - Daily usage stats

### Stripe
- `POST /api/stripe/create-checkout` - Start subscription
- `POST /api/stripe/create-portal` - Manage subscription
- `POST /api/stripe/webhook` - Handle webhooks

### Export (Pro only)
- `GET /api/export/markdown` - Export as Markdown

**Full API documentation:** [api/endpoints.md](./api/endpoints.md)

---

## 🎨 AI Processing Flow

```
User Input + Energy Level
    ↓
Content Moderation (OpenAI Moderation API)
    ↓ (if safe)
GPT-4 Processing
    ↓
{
  processedAction: "Clear action in imperative form",
  actionPath: "quick_win | structural | delegate",
  duration: 5-45 minutes
}
    ↓
Save to Database + Display to User
```

### Action Path Rules
- **quick_win**: 5-15 min, immediate execution
- **structural**: 20-45 min, requires planning
- **delegate**: 10-30 min, can be assigned

### Energy Level Context
- **LOW**: < 15 min, low focus
- **MEDIUM**: 20-45 min, moderate focus
- **HIGH**: 1+ hour, high focus

**Detailed prompts:** [ai/prompts.ts](./ai/prompts.ts)

---

## 📱 PWA & TWA

### Progressive Web App
- **Service Worker**: Stale-while-revalidate for API, cache-first for assets
- **Offline Support**: IndexedDB + background sync
- **Install Prompt**: "Add to Home Screen" on mobile

### Trusted Web Activity (Android)
1. Build with Bubblewrap CLI
2. Configure Digital Asset Links
3. Upload to Google Play Store

**Complete guide:** [pwa/TWA_SETUP.md](./pwa/TWA_SETUP.md)

---

## 🛠️ Background Jobs

All jobs run via `node-cron`:

| Job | Schedule | Purpose |
|-----|----------|---------|
| **cleanup_sessions** | Hourly | Delete expired sessions |
| **cleanup_free_history** | Daily 2 AM | Soft-delete dumps > 7 days (free tier) |
| **hard_delete_dumps** | Weekly Sunday 3 AM | Hard delete after 90 days |
| **cleanup_stripe_events** | Daily 4 AM | Delete events > 30 days |
| **sync_subscriptions** | Daily 5 AM | Sync with Stripe API |
| **update_db_stats** | Daily 6 AM | PostgreSQL ANALYZE |

**Full implementation:** [jobs/cleanup-jobs.ts](./jobs/cleanup-jobs.ts)

---

## 🧪 Testing

```bash
# Run all tests
npm run test

# Run with coverage
npm run test:coverage

# Test specific file
npm run test:watch ai/prompts.test.ts
```

### Test Coverage Goals
- API endpoints: 80%+
- AI processing: 90%+
- Stripe webhooks: 100%

---

## 📦 Deployment

### Build
```bash
npm run build        # Build client + server
npm run db:migrate   # Apply migrations
npm start            # Start production server
```

### Monitoring
- [ ] Sentry for error tracking
- [ ] OpenAI API usage dashboard
- [ ] Stripe webhook failures
- [ ] Daily active users (DAU)
- [ ] Conversion rate (free → pro)

---

## 🔧 Maintenance

### Database Backups (Neon)
- Automatic daily snapshots (7-day retention)
- Point-in-time recovery on paid tiers

### Webhook Retries
Stripe automatically retries failed webhooks:
- 1st retry: 1 hour
- 2nd retry: 6 hours
- 3rd retry: 24 hours

### GDPR Compliance
```typescript
// Delete user data
await deleteUserData(userId);

// Export user data
const data = await exportUserData(userId);
```

---

## 📄 License

MIT License - see [LICENSE](../LICENSE) file

---

## 🤝 Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md) for development guidelines.

---

## 📞 Support

- Email: hello@dump.do
- Twitter: [@dumpdotdo](https://twitter.com/dumpdotdo)
- GitHub Issues: [github.com/your-org/dump-do/issues](https://github.com/your-org/dump-do/issues)

---

## 🎯 Roadmap

- [x] Core dump processing
- [x] Freemium model
- [x] PWA + TWA
- [ ] Team plans
- [ ] Slack integration
- [ ] Weekly insights email
- [ ] Custom AI models per user
- [ ] Voice dump input

---

**Built with ❤️ by the Dump.do team**
