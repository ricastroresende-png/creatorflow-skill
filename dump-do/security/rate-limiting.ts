// Rate Limiting Configuration - Dump.do
// Using express-rate-limit with PostgreSQL store

import rateLimit from 'express-rate-limit';
import { RateLimitRequestHandler } from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { createClient } from 'redis';

// ============================================================================
// CONFIGURATION
// ============================================================================

interface RateLimitConfig {
  windowMs: number;
  max: number;
  message: string;
  standardHeaders: boolean;
  legacyHeaders: boolean;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
}

// ============================================================================
// SLIDING WINDOW STORE (Redis recommended for production)
// ============================================================================

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  socket: {
    reconnectStrategy: (retries) => Math.min(retries * 50, 500),
  },
});

redisClient.on('error', (err) => {
  console.error('Redis rate limit store error:', err);
});

await redisClient.connect();

const redisStore = new RedisStore({
  client: redisClient,
  prefix: 'rl:', // Rate limit prefix
});

// ============================================================================
// RATE LIMITERS
// ============================================================================

/**
 * API Dump Endpoint Rate Limiter
 * - 10 requests per minute per user
 * - Most restrictive limit (AI processing is expensive)
 */
export const dumpRateLimit: RateLimitRequestHandler = rateLimit({
  store: redisStore,
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,

  // Key by user ID (not IP) since authenticated
  keyGenerator: (req) => {
    const userId = req.session?.user?.id || req.ip;
    return `dump:${userId}`;
  },

  message: {
    error: 'Rate limit exceeded',
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many dumps in a short time. Please wait before creating another.',
    retryAfter: 60,
  },

  // Skip rate limit for Pro users (optional, for better UX)
  skip: (req) => {
    const user = req.session?.user;
    if (!user) return false;

    // Pro users get 3x higher limit (30/min instead of 10/min)
    const isPro = ['active', 'trialing'].includes(user.subscriptionStatus);
    return false; // Still enforce limit, but with higher threshold
  },
});

/**
 * Pro User Dump Rate Limiter (higher limit)
 */
export const proDumpRateLimit: RateLimitRequestHandler = rateLimit({
  store: redisStore,
  windowMs: 60 * 1000,
  max: 30, // 3x higher
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `dump:pro:${req.session.user.id}`,
  message: {
    error: 'Rate limit exceeded',
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many dumps. Please wait 30 seconds.',
    retryAfter: 30,
  },
});

/**
 * General API Rate Limiter
 * - 100 requests per minute per IP
 * - Applied to all /api/* routes that don't have specific limits
 */
export const generalApiRateLimit: RateLimitRequestHandler = rateLimit({
  store: redisStore,
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `api:${req.ip}`,
  message: {
    error: 'Rate limit exceeded',
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests. Please slow down.',
    retryAfter: 60,
  },

  // Skip for specific routes with their own limits
  skip: (req) => {
    const path = req.path;
    return (
      path.startsWith('/api/dump') ||
      path.startsWith('/api/auth') ||
      path.startsWith('/api/stripe/webhook')
    );
  },
});

/**
 * Auth Route Rate Limiter
 * - 20 requests per 15 minutes per IP
 * - Prevents brute force attacks
 */
export const authRateLimit: RateLimitRequestHandler = rateLimit({
  store: redisStore,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `auth:${req.ip}`,
  message: {
    error: 'Rate limit exceeded',
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
    retryAfter: 900,
  },
});

/**
 * Export Route Rate Limiter (Pro only)
 * - 5 exports per hour per user
 * - Exports can be resource-intensive
 */
export const exportRateLimit: RateLimitRequestHandler = rateLimit({
  store: redisStore,
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `export:${req.session.user.id}`,
  message: {
    error: 'Rate limit exceeded',
    code: 'EXPORT_RATE_LIMIT_EXCEEDED',
    message: 'Too many exports. You can export up to 5 times per hour.',
    retryAfter: 3600,
  },
});

// ============================================================================
// DYNAMIC RATE LIMITER (based on user tier)
// ============================================================================

export function createDynamicDumpRateLimit() {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.session?.user;

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const isPro = ['active', 'trialing'].includes(user.subscriptionStatus);
    const limiter = isPro ? proDumpRateLimit : dumpRateLimit;

    return limiter(req, res, next);
  };
}

// ============================================================================
// RATE LIMIT BYPASS (for admins/testing)
// ============================================================================

export function bypassRateLimit(req: Request): boolean {
  // Bypass for Stripe webhooks
  if (req.path === '/api/stripe/webhook') {
    return true;
  }

  // Bypass for health check
  if (req.path === '/health') {
    return true;
  }

  // Bypass for admin users (if X-Admin-Token header matches)
  const adminToken = req.headers['x-admin-token'];
  if (adminToken === process.env.ADMIN_BYPASS_TOKEN) {
    return true;
  }

  return false;
}

// ============================================================================
// USAGE TRACKING (separate from rate limiting)
// ============================================================================

/**
 * Track daily dump usage for free tier users
 * This is NOT a rate limit, but a daily quota
 */
export async function checkDailyUsage(userId: string, db: Database): Promise<{
  allowed: boolean;
  used: number;
  limit: number | null;
}> {
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user[0]) {
    throw new Error('User not found');
  }

  // Pro users have unlimited dumps
  const isPro = ['active', 'trialing'].includes(user[0].subscriptionStatus);
  if (isPro) {
    return { allowed: true, used: 0, limit: null };
  }

  // Count today's dumps for free users
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dumpsToday = await db
    .select({ count: sql<number>`count(*)` })
    .from(dumps)
    .where(
      and(
        eq(dumps.userId, userId),
        gte(dumps.createdAt, today),
        isNull(dumps.deletedAt)
      )
    );

  const used = dumpsToday[0]?.count || 0;
  const limit = 5;

  return {
    allowed: used < limit,
    used,
    limit,
  };
}

// ============================================================================
// MIDDLEWARE SETUP
// ============================================================================

/**
 * Apply rate limiters to Express app
 */
export function setupRateLimiting(app: Express) {
  // Health check - no rate limit
  app.get('/health', (req, res, next) => next());

  // Stripe webhook - no rate limit (critical for payments)
  app.post('/api/stripe/webhook', (req, res, next) => next());

  // Auth routes - 20/15min
  app.use('/api/auth/*', authRateLimit);

  // Dump route - dynamic (10/min free, 30/min pro)
  app.use('/api/dump', createDynamicDumpRateLimit());

  // Export route - 5/hour (pro only)
  app.use('/api/export/*', exportRateLimit);

  // General API - 100/min (applied last, after specific limits)
  app.use('/api/*', generalApiRateLimit);
}

// ============================================================================
// MONITORING
// ============================================================================

/**
 * Get rate limit stats for monitoring
 */
export async function getRateLimitStats(userId: string): Promise<{
  dump: { remaining: number; resetAt: Date };
  api: { remaining: number; resetAt: Date };
}> {
  const dumpKey = `dump:${userId}`;
  const apiKey = `api:${userId}`;

  const [dumpData, apiData] = await Promise.all([
    redisClient.get(dumpKey),
    redisClient.get(apiKey),
  ]);

  return {
    dump: {
      remaining: 10 - (parseInt(dumpData || '0')),
      resetAt: new Date(Date.now() + 60000),
    },
    api: {
      remaining: 100 - (parseInt(apiData || '0')),
      resetAt: new Date(Date.now() + 60000),
    },
  };
}

// ============================================================================
// CLEANUP
// ============================================================================

/**
 * Gracefully close Redis connection on shutdown
 */
export async function closeRateLimitStore() {
  await redisClient.quit();
  console.log('Rate limit store closed');
}
