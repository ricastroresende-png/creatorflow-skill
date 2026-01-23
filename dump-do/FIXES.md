## Correções Críticas Implementadas - Dump.do

Este documento detalha todas as correções aplicadas à arquitetura original, baseadas na análise técnica profunda.

---

## 🔴 Problemas Críticos (BLOQUEADORES)

### 1. ✅ Observabilidade em Produção

**Problema Original:**
- Sem error tracking
- Webhooks Stripe falhando silenciosamente
- Impossível debugar problemas em produção

**Solução Implementada:**
📄 `security/observability.ts`

**Features:**
- ✅ Sentry integration completa
- ✅ Structured logging (JSON format)
- ✅ Stripe webhook monitoring com alertas críticos
- ✅ OpenAI usage tracking para controle de custos
- ✅ Performance middleware (detecta endpoints lentos > 1s)
- ✅ Health check com dependency monitoring
- ✅ Slack alerts para falhas críticas

**Como usar:**
```typescript
// server/index.ts
import { initializeSentry, sentryRequestHandler, sentryTracingHandler, sentryErrorHandler, performanceMiddleware } from './security/observability';

initializeSentry(app);
app.use(sentryRequestHandler());
app.use(sentryTracingHandler());
app.use(performanceMiddleware);

// ... routes ...

app.use(sentryErrorHandler()); // Must be after routes
```

**Variáveis de ambiente necessárias:**
```bash
SENTRY_DSN=https://xxx@sentry.io/xxx
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/xxx (optional)
```

---

### 2. ✅ Idempotência de Webhooks Stripe

**Problema Original:**
- Race condition entre check e insert
- Webhook pode ser processado 2x → double charge

**Solução Implementada:**
📄 `stripe/integration-fixed.ts`

**Correção:**
```typescript
// ❌ ANTES (vulnerável)
const exists = await db.query.stripeEvents.findFirst({ ... });
if (!exists) {
  await db.insert(stripeEvents).values({ ... });
  await processWebhook();
}

// ✅ DEPOIS (seguro)
try {
  await db.insert(stripeEvents).values({ id: event.id, ... });
  // Se chegou aqui, é a primeira vez
  await processWebhook();
} catch (error) {
  if (isDuplicateKeyError(error)) {
    // Já processado, retornar 200
    return;
  }
  throw error;
}
```

**Mudanças no schema:**
- `stripe_events.id` é PRIMARY KEY (garante unicidade no banco)

**Melhorias adicionais:**
- ✅ getUserIdFromStripeObject com múltiplos fallbacks
- ✅ Adiciona userId ao metadata se faltando
- ✅ Log de conversão trial → paid
- ✅ Tratamento robusto de payment_failed

---

### 3. ✅ Session Management para PWA

**Problema Original:**
- Sessão expira → usuário offline vê erro genérico
- Sem refresh token logic
- UX péssima em mobile

**Solução Implementada:**
📄 `security/auth-refresh-tokens.ts`

**Arquitetura:**
```
Access Token (JWT, 15 min) → curta duração, não revogável
Refresh Token (DB, 30 dias) → longa duração, revogável
```

**Nova tabela:**
```sql
CREATE TABLE refresh_tokens (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(255) REFERENCES users(id),
  token VARCHAR(255) UNIQUE NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  last_used_at TIMESTAMP,
  device_info VARCHAR(500),
  ip_address VARCHAR(45)
);
```

**Client-side integration:**
```typescript
// Interceptor automático
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401 && error.response?.data?.code === 'TOKEN_EXPIRED') {
      // Refresh automaticamente
      const { accessToken } = await api.post('/api/auth/refresh', { refreshToken });
      localStorage.setItem('accessToken', accessToken);

      // Retry original request
      return api(originalRequest);
    }
    return Promise.reject(error);
  }
);
```

**Benefícios:**
- ✅ Usuário nunca vê "sessão expirada" inesperadamente
- ✅ Funciona offline (até refresh token expirar em 30 dias)
- ✅ Revogação granular (logout all devices)
- ✅ Tracking de dispositivos

---

## 🟡 Problemas Significativos (HIGH PRIORITY)

### 4. ✅ Rate Limiting Tier-Aware

**Problema Original:**
- Free e Pro têm mesmo limite (10/min)
- Rate limit por IP, não por user
- Upgrade não limpa limites imediatamente

**Solução Implementada:**
📄 `security/rate-limiting-fixed.ts`

**Novos limites:**
```typescript
const RATE_LIMITS = {
  free: {
    dump: { max: 2, window: 60000 },  // 2/min (não 10!)
    api: { max: 30, window: 60000 },
  },
  pro: {
    dump: { max: 100, window: 60000 }, // Efetivamente ilimitado
    api: { max: 500, window: 60000 },
  },
};
```

**Key features:**
- ✅ Rate limit por userId (não IP)
- ✅ Diferenciação free vs pro
- ✅ Daily quota separado de rate limit
- ✅ Função `resetRateLimitsOnUpgrade()` chamada do webhook Stripe

**Correção de UX:**
```typescript
// Webhook Stripe
if (event.type === 'customer.subscription.created') {
  await updateUserSubscription(userId, subscription);
  await resetDailyQuotaOnUpgrade(userId);     // ✅ Limpa quota
  await resetRateLimitsOnUpgrade(userId);     // ✅ Limpa rate limits
}
```

---

### 5. ✅ Timezone-Aware Daily Usage

**Problema Original:**
- Reset diário em UTC, não timezone do usuário
- Brasileiro vê reset às 21h (não 00h)
- Limites inconsistentes

**Solução Implementada:**
📄 `services/usage-tracker-fixed.ts`

**Nova coluna:**
```sql
ALTER TABLE users ADD COLUMN timezone VARCHAR(100) DEFAULT 'UTC';
```

**Lógica corrigida:**
```typescript
// ✅ Detecta timezone do browser
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
await api.post('/api/user/timezone', { timezone });

// ✅ Reset no horário local do usuário
const dayStart = getDayStartInUserTimezone('America/Sao_Paulo');
// → 2024-01-22T03:00:00Z (00h em SP)

const todayDumps = await db.query.dumps.where(
  gte(dumps.createdAt, dayStart)
);
```

**UI melhorada:**
```typescript
// Antes: "Resets at 2024-01-23T00:00:00Z" (confuso)
// Depois: "Resets Jan 23 at 12:00 AM BRT" (claro)
```

---

## 🟢 Melhorias de Qualidade (TECH DEBT)

### 6. ✅ Prompt Versioning

**Problema Original:**
- Mudanças no prompt quebram dumps antigos
- Impossível fazer A/B testing
- Sem histórico de mudanças

**Solução Implementada:**
📄 `ai/prompts-versioned.ts`

**Sistema de versões:**
```typescript
export const PROMPT_VERSIONS = {
  v1: { name: 'Initial', date: '2026-01-22', enabled: false },
  v2: { name: 'Better extraction', date: '2026-02-01', enabled: true },
};
```

**A/B Testing:**
```bash
# .env
AB_TEST_PROMPT=v1:50,v2:50  # 50% v1, 50% v2
```

**Analytics:**
```typescript
const analytics = await comparePromptVersions();
// {
//   v1: { completionRate: 0.72, avgDuration: 28 },
//   v2: { completionRate: 0.85, avgDuration: 24 }
// }
```

**Nova coluna:**
```sql
ALTER TABLE dumps ADD COLUMN prompt_version VARCHAR(10) DEFAULT 'v2';
```

---

### 7. ✅ Zod Validation

**Problema Original:**
- Validação manual propensa a erros
- Sem type safety em runtime
- Content pode vir como null/undefined

**Solução Implementada:**
📄 `api/validation.ts`

**Uso:**
```typescript
// server/routes.ts
import { validate, CreateDumpSchema } from './api/validation';

app.post(
  '/api/dump',
  requireAuth,
  validate(CreateDumpSchema), // ✅ Valida automaticamente
  async (req, res) => {
    // req.body é 100% seguro aqui
    const { content, energyLevel } = req.body;
    // content: string (1-5000 chars, trimmed)
    // energyLevel: 'LOW' | 'MEDIUM' | 'HIGH'
  }
);
```

**Validações implementadas:**
- ✅ CreateDumpSchema (content, energyLevel)
- ✅ GetDumpsQuerySchema (limit, offset, completed)
- ✅ CreateCheckoutSchema (priceId, interval)
- ✅ UpdateTimezoneSchema (timezone validation)
- ✅ RefreshTokenSchema
- ✅ Custom validators (safe content, date ranges)

---

## 📊 Comparação Before/After

| Feature | Antes | Depois |
|---------|-------|--------|
| **Error Tracking** | ❌ Nenhum | ✅ Sentry + structured logs |
| **Webhook Idempotency** | ⚠️ Race condition | ✅ DB unique constraint |
| **Offline Auth** | ❌ Sessão expira | ✅ Refresh token (30 dias) |
| **Rate Limits** | 🔴 10/min para todos | ✅ 2/min free, 100/min pro |
| **Daily Reset** | 🔴 UTC (errado) | ✅ Timezone do usuário |
| **Prompt Changes** | ❌ Quebra histórico | ✅ Versionamento + A/B |
| **Validation** | ⚠️ Manual | ✅ Zod schemas |
| **Upgrade Flow** | 🔴 Limites não limpam | ✅ Reset automático |

---

## 🚀 Plano de Implementação

### Semana 1 (CRÍTICO)
```bash
# Dia 1-2: Observability
npm install @sentry/node @sentry/profiling-node
# Implementar observability.ts
# Configurar SENTRY_DSN

# Dia 3: Stripe Idempotency
# Migrar para integration-fixed.ts
npm run db:migrate

# Dia 4-5: Refresh Tokens
# Criar tabela refresh_tokens
# Implementar auth-refresh-tokens.ts
# Atualizar client interceptors
```

### Semana 2 (IMPORTANTE)
```bash
# Dia 1-2: Rate Limiting
npm install rate-limit-redis
# Migrar para rate-limiting-fixed.ts

# Dia 3-4: Timezone
# ALTER TABLE users ADD COLUMN timezone
# Implementar usage-tracker-fixed.ts
# Adicionar timezone detection no client

# Dia 5: Testing
# Testar todos os fluxos críticos
```

### Semana 3 (POLIMENTO)
```bash
# Dia 1-2: Prompt Versioning
# ALTER TABLE dumps ADD COLUMN prompt_version
# Migrar para prompts-versioned.ts

# Dia 3-4: Zod Validation
npm install zod
# Implementar validation.ts em todas as rotas

# Dia 5: Documentação
# Atualizar README com novos fluxos
```

---

## 📝 Checklist de Deploy

Antes de produção:

### Banco de Dados
- [ ] Criar tabela `refresh_tokens`
- [ ] Adicionar coluna `users.timezone`
- [ ] Adicionar coluna `dumps.prompt_version`
- [ ] Verificar índice `stripe_events.id` é PRIMARY KEY

### Environment Variables
- [ ] `SENTRY_DSN` configurado
- [ ] `JWT_ACCESS_SECRET` gerado (openssl rand -hex 64)
- [ ] `JWT_REFRESH_SECRET` gerado (diferente do access)
- [ ] `REDIS_URL` configurado
- [ ] `SLACK_WEBHOOK_URL` (opcional)
- [ ] `PROMPT_VERSION=v2`

### Código
- [ ] Substituir `stripe/integration.ts` → `stripe/integration-fixed.ts`
- [ ] Substituir `security/rate-limiting.ts` → `security/rate-limiting-fixed.ts`
- [ ] Adicionar `security/observability.ts` ao app
- [ ] Adicionar `security/auth-refresh-tokens.ts`
- [ ] Adicionar `api/validation.ts` em todas as rotas
- [ ] Substituir `ai/prompts.ts` → `ai/prompts-versioned.ts`
- [ ] Adicionar `services/usage-tracker-fixed.ts`

### Client-Side
- [ ] Adicionar interceptor de refresh token
- [ ] Detectar e enviar timezone no primeiro load
- [ ] Armazenar accessToken + refreshToken no localStorage
- [ ] Tratar erro 401 com código TOKEN_EXPIRED

### Testes
- [ ] Testar webhook Stripe 2x (idempotência)
- [ ] Testar refresh token após 15min
- [ ] Testar rate limit free vs pro
- [ ] Testar timezone reset (várias timezones)
- [ ] Testar upgrade (limites devem limpar)

---

## 💰 Custo Adicional

| Serviço | Uso | Custo/mês |
|---------|-----|-----------|
| **Sentry** | 5k errors/mês | $0 (free tier) |
| **Redis (Upstash)** | Rate limiting | $0 (10k cmds/day free) |
| **Slack** | Alertas | $0 (webhooks grátis) |
| **Storage** | +2 tabelas (refresh_tokens, stripe_events) | ~$1 |
| **Total** | | **~$1/mês** |

---

## 🎯 Próximos Passos

Após implementar essas correções:

1. **Monitoramento:** Configurar dashboard Sentry para acompanhar erros
2. **Alertas:** Testar Slack notifications em staging
3. **Load Testing:** Simular 1000 requests simultâneos
4. **A/B Testing:** Rodar v1 vs v2 de prompts com 50% split
5. **Documentação:** Atualizar README com novos fluxos
6. **Analytics:** Criar dashboard de conversion rate trial → paid

---

## 📧 Suporte

Dúvidas sobre implementação:
- Sentry: https://docs.sentry.io/platforms/node/
- Zod: https://zod.dev
- JWT: https://jwt.io
- Stripe Idempotency: https://stripe.com/docs/webhooks/best-practices

---

**Versão:** 2.0.0 (Correções Críticas)
**Data:** 2026-01-22
**Status:** ✅ Pronto para Implementação
