// Daily Usage Tracking - Dump.do (FIXED VERSION)
// ✅ Timezone-aware daily reset
// ✅ Accurate "resets at midnight user's local time"

import { db } from '../database/client';
import { users, dumps } from '../database/schema';
import { eq, and, gte, isNull } from 'drizzle-orm';
import { formatInTimeZone, zonedTimeToUtc, utcToZonedTime } from 'date-fns-tz';
import { startOfDay, addDays, parseISO } from 'date-fns';
import { logger } from '../security/observability';

// ============================================================================
// USER TIMEZONE MANAGEMENT
// ============================================================================

/**
 * Get user's timezone (from profile or infer from IP)
 */
export async function getUserTimezone(userId: string): Promise<string> {
  const user = await db
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  // Return user's stored timezone or default to UTC
  return user[0]?.timezone || 'UTC';
}

/**
 * Set user's timezone (called on signup or settings update)
 */
export async function setUserTimezone(
  userId: string,
  timezone: string
): Promise<void> {
  // Validate timezone
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
  } catch {
    throw new Error(`Invalid timezone: ${timezone}`);
  }

  await db.update(users).set({ timezone }).where(eq(users.id, userId));

  logger.info('User timezone updated', { userId, timezone });
}

/**
 * Detect timezone from browser (client-side call)
 * POST /api/user/timezone { timezone: "America/Sao_Paulo" }
 */
export async function detectAndSaveTimezone(
  userId: string,
  clientTimezone: string
): Promise<void> {
  const user = await db
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  // Only set if user hasn't manually set timezone
  if (!user[0]?.timezone) {
    await setUserTimezone(userId, clientTimezone);
  }
}

// ============================================================================
// ✅ FIX: TIMEZONE-AWARE DAILY USAGE
// ============================================================================

/**
 * Get start of day in user's timezone (as UTC date)
 */
export function getDayStartInUserTimezone(
  timezone: string,
  date: Date = new Date()
): Date {
  // Convert current time to user's timezone
  const zonedDate = utcToZonedTime(date, timezone);

  // Get start of day in that timezone
  const dayStart = startOfDay(zonedDate);

  // Convert back to UTC for database query
  return zonedTimeToUtc(dayStart, timezone);
}

/**
 * Get daily usage for user (timezone-aware)
 */
export async function getDailyUsage(userId: string): Promise<{
  used: number;
  limit: number | null;
  unlimited: boolean;
  resetsAt: Date;
  timezone: string;
}> {
  // Get user and their timezone
  const user = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user[0]) {
    throw new Error('User not found');
  }

  const timezone = user[0].timezone || 'UTC';

  // Check if Pro user (unlimited)
  const isPro = ['active', 'trialing'].includes(user[0].subscriptionStatus || '');

  if (isPro) {
    return {
      used: 0,
      limit: null,
      unlimited: true,
      resetsAt: new Date(), // Doesn't matter for Pro
      timezone,
    };
  }

  // Get start of day in user's timezone
  const dayStart = getDayStartInUserTimezone(timezone);

  // Count dumps created today (in user's timezone)
  const todayDumps = await db
    .select()
    .from(dumps)
    .where(
      and(
        eq(dumps.userId, userId),
        gte(dumps.createdAt, dayStart),
        isNull(dumps.deletedAt)
      )
    );

  // Calculate when usage resets (start of next day in user's timezone)
  const nextDayStart = addDays(dayStart, 1);

  return {
    used: todayDumps.length,
    limit: 5,
    unlimited: false,
    resetsAt: nextDayStart,
    timezone,
  };
}

/**
 * Check if user can create dump (daily limit check)
 */
export async function canCreateDump(userId: string): Promise<{
  allowed: boolean;
  reason?: string;
  usage: {
    used: number;
    limit: number | null;
    resetsAt: Date;
  };
}> {
  const usage = await getDailyUsage(userId);

  // Pro users always allowed
  if (usage.unlimited) {
    return {
      allowed: true,
      usage: {
        used: usage.used,
        limit: usage.limit,
        resetsAt: usage.resetsAt,
      },
    };
  }

  // Check if limit reached
  if (usage.used >= usage.limit!) {
    return {
      allowed: false,
      reason: `Daily limit reached (${usage.limit} dumps). Resets at ${formatInTimeZone(
        usage.resetsAt,
        usage.timezone,
        'h:mm a zzz'
      )}.`,
      usage: {
        used: usage.used,
        limit: usage.limit,
        resetsAt: usage.resetsAt,
      },
    };
  }

  return {
    allowed: true,
    usage: {
      used: usage.used,
      limit: usage.limit,
      resetsAt: usage.resetsAt,
    },
  };
}

// ============================================================================
// API ENDPOINT HANDLER
// ============================================================================

/**
 * GET /api/usage
 * Returns usage with timezone-aware reset time
 */
export async function handleGetUsage(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const usage = await getDailyUsage(userId);

    // Format reset time in user's timezone for display
    const resetTimeFormatted = formatInTimeZone(
      usage.resetsAt,
      usage.timezone,
      "MMM d 'at' h:mm a zzz"
    );

    res.json({
      used: usage.used,
      limit: usage.limit,
      unlimited: usage.unlimited,
      resetsAt: usage.resetsAt.toISOString(),
      resetsAtFormatted: resetTimeFormatted,
      timezone: usage.timezone,
    });
  } catch (error) {
    logger.error('Failed to get usage', error as Error, { userId });
    res.status(500).json({ error: 'Failed to get usage' });
  }
}

// ============================================================================
// USAGE HISTORY & ANALYTICS
// ============================================================================

/**
 * Get usage history by day (for analytics dashboard)
 */
export async function getUsageHistory(
  userId: string,
  days: number = 30
): Promise<
  Array<{
    date: string;
    count: number;
  }>
> {
  const timezone = await getUserTimezone(userId);
  const startDate = getDayStartInUserTimezone(timezone, addDays(new Date(), -days));

  const allDumps = await db
    .select({ createdAt: dumps.createdAt })
    .from(dumps)
    .where(
      and(
        eq(dumps.userId, userId),
        gte(dumps.createdAt, startDate),
        isNull(dumps.deletedAt)
      )
    )
    .orderBy(dumps.createdAt);

  // Group by date in user's timezone
  const grouped = new Map<string, number>();

  for (const dump of allDumps) {
    const dateInUserTz = formatInTimeZone(dump.createdAt, timezone, 'yyyy-MM-dd');
    grouped.set(dateInUserTz, (grouped.get(dateInUserTz) || 0) + 1);
  }

  // Convert to array
  return Array.from(grouped.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Get average dumps per day (for analytics)
 */
export async function getAverageDumpsPerDay(
  userId: string,
  days: number = 30
): Promise<number> {
  const history = await getUsageHistory(userId, days);
  const total = history.reduce((sum, day) => sum + day.count, 0);
  return total / days;
}

// ============================================================================
// TIMEZONE DETECTION (CLIENT-SIDE)
// ============================================================================

/*
// client/src/App.tsx
import { useEffect } from 'react';
import api from './lib/api';

function App() {
  useEffect(() => {
    // Detect and save user's timezone on first load
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    api.post('/api/user/timezone', { timezone }).catch((err) => {
      console.error('Failed to save timezone:', err);
    });
  }, []);

  return <YourApp />;
}

// client/src/components/UsageIndicator.tsx
import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';

function UsageIndicator() {
  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: async () => {
      const res = await api.get('/api/usage');
      return res.data;
    },
  });

  if (!usage) return null;

  if (usage.unlimited) {
    return <div>Unlimited dumps (Pro)</div>;
  }

  return (
    <div>
      <div>{usage.used} / {usage.limit} dumps used today</div>
      <div className="text-sm text-gray-500">
        Resets {usage.resetsAtFormatted}
      </div>
    </div>
  );
}
*/

// ============================================================================
// MIGRATION: ADD TIMEZONE COLUMN
// ============================================================================

/*
-- database/migrations/add_user_timezone.sql
ALTER TABLE users
  ADD COLUMN timezone VARCHAR(100) DEFAULT 'UTC';

CREATE INDEX users_timezone_idx ON users(timezone);

-- Backfill existing users with UTC
UPDATE users
SET timezone = 'UTC'
WHERE timezone IS NULL;
*/

// ============================================================================
// TESTING
// ============================================================================

/**
 * Test timezone handling with different timezones
 */
export async function testTimezoneHandling(): Promise<void> {
  const testCases = [
    { timezone: 'America/Sao_Paulo', expectedOffset: -3 }, // UTC-3
    { timezone: 'America/New_York', expectedOffset: -5 }, // UTC-5
    { timezone: 'Europe/London', expectedOffset: 0 }, // UTC+0
    { timezone: 'Asia/Tokyo', expectedOffset: 9 }, // UTC+9
  ];

  for (const { timezone, expectedOffset } of testCases) {
    const now = new Date('2024-01-22T14:00:00Z'); // 2 PM UTC
    const dayStart = getDayStartInUserTimezone(timezone, now);

    const hoursDiff = (now.getTime() - dayStart.getTime()) / (1000 * 60 * 60);

    console.log({
      timezone,
      now: now.toISOString(),
      dayStart: dayStart.toISOString(),
      hoursDiff,
      expectedOffset,
    });
  }
}

// ============================================================================
// USAGE IN EXPRESS APP
// ============================================================================

/*
// server/routes.ts
import { handleGetUsage, canCreateDump, detectAndSaveTimezone } from './services/usage-tracker-fixed';

// Get usage
app.get('/api/usage', requireAuth, handleGetUsage);

// Set timezone
app.post('/api/user/timezone', requireAuth, async (req, res) => {
  const { timezone } = req.body;
  await detectAndSaveTimezone(req.user.id, timezone);
  res.json({ success: true });
});

// Check before creating dump
app.post('/api/dump', requireAuth, async (req, res) => {
  const check = await canCreateDump(req.user.id);

  if (!check.allowed) {
    return res.status(403).json({
      error: 'Daily limit reached',
      reason: check.reason,
      usage: check.usage,
    });
  }

  // Process dump...
});
*/
