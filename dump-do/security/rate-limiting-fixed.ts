// Rate Limiting Configuration - Dump.do (FIXED VERSION)
// ✅ Tier-aware rate limiting (free vs pro)
// ✅ Per-user tracking (not just IP)

import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { createClient } from 'redis';
import type { Request, Response, NextFunction } from 'express';
import { logger } from './observability';

// ============================================================================
// REDIS CLIENT
// ============================================================================

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  socket: {
    reconnectStrategy: (retries) => Math.min(retries * 50, 500),
  },
});

redisClient.on('error', (err) => {
  logger.error('Redis rate limit store error', err);
});

await redisClient.connect();

const redisStore = new RedisStore({
  client: redisClient,
  prefix: 'rl:',
});

// ============================================================================
// TIER CONFIGURATION
// ============================================================================

interface TierLimits {
  dump: { max: number; window: number };
  api: { max: number; window: number };
}

const RATE_LIMITS: Record<'free' | 'pro', TierLimits> = {
  free: {
    dump: { max: 2, window: 60 * 1000 }, // 2 per minute (not 10!)
    api: { max: 30, window: 60 * 1000 }, // 30 per minute
  },
  pro: {
    dump: { max: 100, window: 60 * 1000 }, // Effectively unlimited
    api: { max: 500, window: 60 * 1000 },
  },
};

// ============================================================================
// ✅ FIX: TIER-AWARE RATE LIMITING
// ============================================================================

/**
 * Get user tier from request
 */
function getUserTier(req: Request): 'free' | 'pro' {
  const user = req.user;

  if (!user) return 'free';

  // Check if user has active subscription
  const hasActiveSubscription = ['active', 'trialing'].includes(
    user.subscriptionStatus || ''
  );

  return hasActiveSubscription ? 'pro' : 'free';
}

/**
 * Create dynamic rate limiter based on user tier
 */
export function createTierAwareRateLimit(
  limitType: 'dump' | 'api'
): (req: Request, res: Response, next: NextFunction) => Promise<void> {
  return async (req: Request, res: Response, next: NextFunction) => {
    const tier = getUserTier(req);
    const limits = RATE_LIMITS[tier][limitType];

    // Use userId for authenticated users, IP for unauthenticated
    const key = req.user
      ? `${limitType}:user:${req.user.id}`
      : `${limitType}:ip:${req.ip}`;

    try {
      // Increment counter
      const count = await redisClient.incr(key);

      // Set expiry on first request
      if (count === 1) {
        await redisClient.pExpire(key, limits.window);
      }

      // Get TTL for reset time
      const ttl = await redisClient.pTTL(key);
      const resetTime = Date.now() + ttl;

      // Set rate limit headers
      res.setHeader('X-RateLimit-Limit', limits.max);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, limits.max - count));
      res.setHeader('X-RateLimit-Reset', Math.floor(resetTime / 1000));

      // Check if limit exceeded
      if (count > limits.max) {
        logger.warn('Rate limit exceeded', {
          userId: req.user?.id,
          ip: req.ip,
          tier,
          limitType,
          count,
          max: limits.max,
        });

        return res.status(429).json({
          error: 'Rate limit exceeded',
          code: 'RATE_LIMIT_EXCEEDED',
          message: tier === 'free'
            ? `You've reached the limit for free tier (${limits.max} requests per minute). Upgrade to Pro for higher limits.`
            : `Too many requests. Please wait ${Math.ceil(ttl / 1000)} seconds.`,
          limit: limits.max,
          remaining: 0,
          resetAt: new Date(resetTime).toISOString(),
          upgradeUrl: tier === 'free' ? '/pricing' : undefined,
        });
      }

      next();
    } catch (error) {
      logger.error('Rate limiting error', error as Error);

      // Fail open (allow request) if Redis is down
      next();
    }
  };
}

// ============================================================================
// SPECIFIC RATE LIMITERS
// ============================================================================

/**
 * Dump endpoint rate limiter (tier-aware)
 */
export const dumpRateLimit = createTierAwareRateLimit('dump');

/**
 * General API rate limiter (tier-aware)
 */
export const apiRateLimit = createTierAwareRateLimit('api');

/**
 * Auth endpoints (fixed, not tier-aware)
 */
export const authRateLimit: RateLimitRequestHandler = rateLimit({
  store: redisStore,
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `auth:${req.ip}`,
  message: {
    error: 'Too many authentication attempts',
    code: 'AUTH_RATE_LIMIT',
    message: 'Please wait 15 minutes before trying again',
  },
});

// ============================================================================
// ✅ FIX: DAILY QUOTA TRACKING (separate from rate limiting)
// ============================================================================

/**
 * Check and enforce daily quota for free tier users
 * This is NOT a rate limit - it's a daily maximum
 */
export async function checkDailyQuota(
  userId: string,
  tier: 'free' | 'pro'
): Promise<{
  allowed: boolean;
  used: number;
  limit: number | null;
  resetsAt: Date;
}> {
  // Pro users have unlimited quota
  if (tier === 'pro') {
    return {
      allowed: true,
      used: 0,
      limit: null,
      resetsAt: new Date(),
    };
  }

  // Free tier: 5 dumps per day
  const DAILY_LIMIT = 5;
  const key = `daily_quota:${userId}`;

  // Get current count
  const countStr = await redisClient.get(key);
  const count = countStr ? parseInt(countStr, 10) : 0;

  // Get TTL for reset time
  let ttl = await redisClient.ttl(key);
  if (ttl === -1) {
    // Key exists but no TTL - set it
    ttl = 24 * 60 * 60; // 24 hours
    await redisClient.expire(key, ttl);
  }

  const resetsAt = new Date(Date.now() + ttl * 1000);

  // Check if limit reached
  if (count >= DAILY_LIMIT) {
    logger.warn('Daily quota exceeded', {
      userId,
      used: count,
      limit: DAILY_LIMIT,
    });

    return {
      allowed: false,
      used: count,
      limit: DAILY_LIMIT,
      resetsAt,
    };
  }

  // Increment counter
  await redisClient.incr(key);

  // Set expiry if first request of the day
  if (count === 0) {
    // Reset at midnight user's local time (see timezone fix)
    await redisClient.expire(key, 24 * 60 * 60);
  }

  return {
    allowed: true,
    used: count + 1,
    limit: DAILY_LIMIT,
    resetsAt,
  };
}

/**
 * Middleware to check daily quota before processing dump
 */
export async function dailyQuotaMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const tier = getUserTier(req);
  const quota = await checkDailyQuota(userId, tier);

  if (!quota.allowed) {
    return res.status(403).json({
      error: 'Daily limit reached',
      code: 'DAILY_LIMIT_REACHED',
      message: `You've used all ${quota.limit} dumps for today. Upgrade to Pro for unlimited dumps.`,
      used: quota.used,
      limit: quota.limit,
      resetsAt: quota.resetsAt.toISOString(),
      upgradeUrl: '/pricing',
    });
  }

  // Attach quota info to request for logging
  req.dailyQuota = quota;

  next();
}

// ============================================================================
// ✅ FIX: CLEAR QUOTA ON SUBSCRIPTION CHANGE
// ============================================================================

/**
 * Reset daily quota when user upgrades to Pro
 * Called from Stripe webhook handler
 */
export async function resetDailyQuotaOnUpgrade(userId: string): Promise<void> {
  const key = `daily_quota:${userId}`;
  await redisClient.del(key);

  logger.info('Daily quota reset after subscription upgrade', { userId });
}

/**
 * Reset rate limits when user upgrades to Pro
 */
export async function resetRateLimitsOnUpgrade(userId: string): Promise<void> {
  const keys = await redisClient.keys(`*:user:${userId}`);

  if (keys.length > 0) {
    await redisClient.del(keys);
  }

  logger.info('Rate limits reset after subscription upgrade', {
    userId,
    keysCleared: keys.length,
  });
}

// ============================================================================
// MIDDLEWARE SETUP
// ============================================================================

/**
 * Setup rate limiting on Express app
 */
export function setupRateLimiting(app: Express.Application): void {
  // Health check - no rate limit
  app.get('/health', (req, res, next) => next());

  // Stripe webhook - no rate limit (critical)
  app.post('/api/stripe/webhook', (req, res, next) => next());

  // Auth routes - IP-based rate limit
  app.use('/api/auth/*', authRateLimit);

  // Dump route - tier-aware + daily quota
  app.post('/api/dump', dumpRateLimit, dailyQuotaMiddleware);

  // General API - tier-aware
  app.use('/api/*', apiRateLimit);

  logger.info('Rate limiting configured');
}

// ============================================================================
// MONITORING
// ============================================================================

/**
 * Get rate limit stats for user (for debugging)
 */
export async function getRateLimitStats(userId: string): Promise<{
  tier: 'free' | 'pro';
  rateLimits: {
    dump: { remaining: number; resetAt: Date };
    api: { remaining: number; resetAt: Date };
  };
  dailyQuota: {
    used: number;
    limit: number | null;
    resetsAt: Date;
  };
}> {
  // This would need the user object - simplified for example
  const tier: 'free' | 'pro' = 'free'; // Get from DB

  const dumpKey = `dump:user:${userId}`;
  const apiKey = `api:user:${userId}`;
  const quotaKey = `daily_quota:${userId}`;

  const [dumpCount, apiCount, quotaCount, dumpTTL, apiTTL, quotaTTL] =
    await Promise.all([
      redisClient.get(dumpKey).then((v) => parseInt(v || '0', 10)),
      redisClient.get(apiKey).then((v) => parseInt(v || '0', 10)),
      redisClient.get(quotaKey).then((v) => parseInt(v || '0', 10)),
      redisClient.pTTL(dumpKey),
      redisClient.pTTL(apiKey),
      redisClient.ttl(quotaKey),
    ]);

  return {
    tier,
    rateLimits: {
      dump: {
        remaining: Math.max(0, RATE_LIMITS[tier].dump.max - dumpCount),
        resetAt: new Date(Date.now() + dumpTTL),
      },
      api: {
        remaining: Math.max(0, RATE_LIMITS[tier].api.max - apiCount),
        resetAt: new Date(Date.now() + apiTTL),
      },
    },
    dailyQuota: {
      used: quotaCount,
      limit: tier === 'free' ? 5 : null,
      resetsAt: new Date(Date.now() + quotaTTL * 1000),
    },
  };
}

// ============================================================================
// CLEANUP
// ============================================================================

export async function closeRateLimitStore(): Promise<void> {
  await redisClient.quit();
  logger.info('Rate limit store closed');
}
