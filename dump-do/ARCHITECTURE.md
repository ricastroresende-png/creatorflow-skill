# Dump.do - Arquitetura Técnica Completa

## Stack Tecnológico

| Camada | Tecnologia | Versão |
|--------|-----------|--------|
| **Frontend** | React + TypeScript + Vite | 18.x + 5.x + 5.x |
| **UI** | shadcn/ui + Radix UI + Tailwind CSS | Latest |
| **Roteamento** | Wouter | 3.x |
| **Estado** | TanStack React Query | v5 |
| **Backend** | Express.js + Node.js | 5.x + 20.x |
| **Banco de Dados** | PostgreSQL (Neon) | 15+ |
| **ORM** | Drizzle ORM | Latest |
| **Autenticação** | Replit Auth (OIDC) | - |
| **IA** | OpenAI API (GPT-4) | Latest |
| **Pagamentos** | Stripe | API 2024-x |
| **Cache** | In-memory (node-cache) | 5.x |

## Estrutura de Pastas

```
dump-do/
├── client/                          # Frontend React
│   ├── src/
│   │   ├── components/              # UI Components
│   │   │   ├── ui/                  # shadcn/ui primitives
│   │   │   │   ├── button.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── dialog.tsx
│   │   │   │   └── toast.tsx
│   │   │   ├── DumpInterface.tsx    # Main dump input
│   │   │   ├── ActionDisplay.tsx    # AI action display
│   │   │   ├── Timer.tsx            # Action timer
│   │   │   ├── EnergySelector.tsx   # LOW/MEDIUM/HIGH
│   │   │   ├── HistoryList.tsx      # Dump history
│   │   │   └── UsageIndicator.tsx   # Daily usage (5/5)
│   │   │
│   │   ├── pages/                   # Route pages
│   │   │   ├── Home.tsx             # Main app (auth required)
│   │   │   ├── Landing.tsx          # Public landing page
│   │   │   ├── Pricing.tsx          # Plans comparison
│   │   │   └── NotFound.tsx
│   │   │
│   │   ├── hooks/                   # Custom hooks
│   │   │   ├── use-toast.ts         # Toast notifications
│   │   │   ├── use-user.ts          # User auth state
│   │   │   ├── use-dumps.ts         # Dumps queries
│   │   │   └── use-usage.ts         # Daily usage tracking
│   │   │
│   │   ├── lib/                     # Utilities
│   │   │   ├── queryClient.ts       # React Query config
│   │   │   ├── api.ts               # API client
│   │   │   └── utils.ts             # cn(), formatDate(), etc.
│   │   │
│   │   ├── types/                   # TypeScript types
│   │   │   └── index.ts             # Shared with backend
│   │   │
│   │   ├── App.tsx                  # Root component
│   │   ├── main.tsx                 # Entry point
│   │   └── index.css                # Tailwind imports
│   │
│   ├── public/
│   │   ├── manifest.json            # PWA manifest
│   │   ├── sw.js                    # Service Worker
│   │   ├── icons/                   # PWA icons (192x192, 512x512)
│   │   └── .well-known/
│   │       └── assetlinks.json      # TWA verification
│   │
│   ├── index.html
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── package.json
│
├── server/                          # Backend Express
│   ├── routes.ts                    # All API endpoints
│   ├── middleware/
│   │   ├── auth.ts                  # Replit auth middleware
│   │   ├── rateLimit.ts             # Rate limiting config
│   │   └── errorHandler.ts          # Global error handling
│   │
│   ├── services/
│   │   ├── dumpProcessor.ts         # AI processing logic
│   │   ├── usageTracker.ts          # Daily limit tracking
│   │   ├── sessionCleanup.ts        # Expired sessions cleanup
│   │   └── historyCleanup.ts        # Free tier 7-day cleanup
│   │
│   ├── replit_integrations/
│   │   ├── auth/
│   │   │   ├── index.ts             # OIDC setup
│   │   │   └── callback.ts          # OAuth callback
│   │   │
│   │   ├── ai/
│   │   │   ├── openai.ts            # OpenAI client
│   │   │   ├── prompts.ts           # System prompts
│   │   │   └── moderation.ts        # Content moderation
│   │   │
│   │   └── stripe/
│   │       ├── client.ts            # Stripe SDK
│   │       ├── checkout.ts          # Checkout session
│   │       ├── portal.ts            # Customer portal
│   │       ├── webhooks.ts          # Webhook handler
│   │       └── idempotency.ts       # Event deduplication
│   │
│   ├── storage.ts                   # DB interface
│   ├── index.ts                     # Server entry point
│   └── package.json
│
├── shared/                          # Compartilhado
│   └── schema.ts                    # Drizzle schema + Zod
│
├── scripts/
│   ├── db-migrate.ts                # Run migrations
│   └── seed.ts                      # Test data seeding
│
├── .env.example                     # Environment variables template
├── drizzle.config.ts                # Drizzle ORM config
├── package.json                     # Workspace root
└── README.md
```

## Fluxos Principais

### 1. Fluxo de Autenticação (Replit OIDC)

```
User → Landing Page
  ↓
Click "Login" → /api/auth/login
  ↓
Redirect → Replit OAuth (Google/GitHub/etc)
  ↓
OAuth Callback → /api/auth/callback
  ↓
Create/Update User → Database
  ↓
Set Session → PostgreSQL sessions table
  ↓
Redirect → /home (authenticated)
```

### 2. Fluxo de Dump Processing

```
User Types Dump + Selects Energy Level
  ↓
POST /api/dump { content, energyLevel }
  ↓
Check Rate Limit (10/min)
  ↓
Check Daily Usage (5 for free, unlimited for pro)
  ↓
Safety Check (Moderation API)
  ↓ (if safe)
Send to GPT-4 → Classify action
  ↓
Return { processedAction, actionPath, duration }
  ↓
Save to dumps table
  ↓
Display Action + Start Timer
  ↓
User Completes → PATCH /api/dumps/:id/complete
```

### 3. Fluxo de Upgrade (Stripe)

```
User → Pricing Page
  ↓
Click "Upgrade to Pro"
  ↓
POST /api/stripe/create-checkout
  ↓
Redirect → Stripe Checkout (with 7-day trial)
  ↓
User Pays → Stripe sends webhook
  ↓
POST /api/stripe/webhook (subscription.created)
  ↓
Check stripe_events table (idempotency)
  ↓
Update users table:
  - subscriptionStatus = 'trialing'
  - trialEndsAt = now() + 7 days
  - stripeCustomerId
  ↓
7 days later → webhook (subscription.updated)
  ↓
Update subscriptionStatus = 'active'
```

## Segurança

### Autenticação
- Sessions armazenadas em PostgreSQL (não cookies client-side)
- Session ID aleatório (UUID v4)
- Session expiry: 7 dias de inatividade

### Rate Limiting
```typescript
// Configuração em server/middleware/rateLimit.ts
{
  '/api/dump': { max: 10, window: '1m' },
  '/api/*': { max: 100, window: '1m' },
  '/api/auth/*': { max: 20, window: '15m' }
}
```

### Content Moderation
- OpenAI Moderation API antes de processar dumps
- Keywords blocklist (backup)
- Flag `safetyFlagged` em dumps table

### Stripe Webhooks
- Validação de assinatura (Stripe-Signature header)
- Idempotência via stripe_events table
- Timeout: 30s para processar

## Performance

### Caching Strategy
```typescript
// React Query config
{
  staleTime: 5 * 60 * 1000,  // 5 min
  cacheTime: 10 * 60 * 1000, // 10 min
  refetchOnWindowFocus: false
}
```

### Database Indexes
- `dumps(user_id, created_at DESC)` → historical queries
- `dumps(user_id, deleted_at)` → active dumps
- `sessions(expire)` → cleanup job

### API Response Times (Target)
- `/api/user`: < 50ms (cached)
- `/api/usage`: < 100ms (simple query)
- `/api/dump`: < 3000ms (AI processing)
- `/api/dumps`: < 200ms (with pagination)

## Observability

### Logging
```typescript
// Structured logging format
{
  level: 'info' | 'warn' | 'error',
  timestamp: ISO8601,
  userId: string,
  endpoint: string,
  duration: number,
  message: string,
  error?: Error
}
```

### Monitoring Checklist
- [ ] Sentry integration (error tracking)
- [ ] OpenAI API usage metrics
- [ ] Stripe webhook failures
- [ ] Daily active users (DAU)
- [ ] Conversion rate (free → pro)

## Deployment

### Environment Variables
```bash
# Database
DATABASE_URL=postgresql://...
DATABASE_SSL=true

# Auth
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

# App
NODE_ENV=production
PORT=3000
FRONTEND_URL=https://dump.do
```

### Build Commands
```bash
# Development
npm run dev

# Production build
npm run build        # Build both client and server
npm run db:migrate   # Run migrations
npm start            # Start production server

# Database
npm run db:push      # Dev: auto-migrate
npm run db:studio    # Drizzle Studio UI
```

### Health Checks
```
GET /health → 200 OK
{
  "status": "healthy",
  "database": "connected",
  "uptime": 12345,
  "version": "1.0.0"
}
```

## Testes

### Strategy
```
client/src/__tests__/      # Vitest + React Testing Library
server/__tests__/          # Vitest + Supertest
```

### Coverage Goals
- API endpoints: 80%+
- AI processing: 90%+ (critical path)
- Stripe webhooks: 100% (money involved)

### Test Commands
```bash
npm run test              # Run all tests
npm run test:coverage     # With coverage report
npm run test:watch        # Watch mode
```
