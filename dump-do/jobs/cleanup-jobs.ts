// Cleanup Jobs - Dump.do
// Background jobs for database maintenance and data retention

import cron from 'node-cron';
import { db } from '../database/client';
import { sessions, dumps, stripeEvents, users } from '../database/schema';
import { lt, and, isNull, sql } from 'drizzle-orm';

// ============================================================================
// JOB CONFIGURATION
// ============================================================================

interface JobConfig {
  name: string;
  schedule: string; // Cron format
  enabled: boolean;
  handler: () => Promise<void>;
}

// ============================================================================
// JOB 1: Expired Sessions Cleanup
// ============================================================================

/**
 * Delete expired sessions from database
 * Runs: Every hour
 * Impact: Reduces database size, improves query performance
 */
async function cleanupExpiredSessions(): Promise<void> {
  const startTime = Date.now();

  try {
    const result = await db
      .delete(sessions)
      .where(lt(sessions.expire, new Date()))
      .returning({ sid: sessions.sid });

    const count = result.length;
    const duration = Date.now() - startTime;

    console.log(`[Cleanup] Deleted ${count} expired sessions in ${duration}ms`);

    // Log to monitoring
    await logJobExecution('cleanup_sessions', count, duration, 'success');
  } catch (error) {
    console.error('[Cleanup] Failed to cleanup sessions:', error);
    await logJobExecution('cleanup_sessions', 0, Date.now() - startTime, 'failed', error.message);
  }
}

// ============================================================================
// JOB 2: Free Tier History Cleanup (7-day soft delete)
// ============================================================================

/**
 * Soft-delete dumps older than 7 days for free tier users
 * Runs: Daily at 2 AM
 * Impact: Enforces free tier limits without hard deletes
 */
async function cleanupFreeHistory(): Promise<void> {
  const startTime = Date.now();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  try {
    // Get free tier users (no active subscription)
    const freeUserIds = await db
      .select({ id: users.id })
      .from(users)
      .where(
        or(
          isNull(users.subscriptionStatus),
          sql`${users.subscriptionStatus} NOT IN ('active', 'trialing')`
        )
      );

    const freeIds = freeUserIds.map((u) => u.id);

    if (freeIds.length === 0) {
      console.log('[Cleanup] No free tier users found');
      return;
    }

    // Soft delete old dumps (set deletedAt)
    const result = await db
      .update(dumps)
      .set({ deletedAt: new Date() })
      .where(
        and(
          sql`${dumps.userId} IN (${sql.join(freeIds, sql`, `)})`,
          lt(dumps.createdAt, sevenDaysAgo),
          isNull(dumps.deletedAt)
        )
      )
      .returning({ id: dumps.id });

    const count = result.length;
    const duration = Date.now() - startTime;

    console.log(`[Cleanup] Soft-deleted ${count} dumps (7-day limit) in ${duration}ms`);

    await logJobExecution('cleanup_free_history', count, duration, 'success');
  } catch (error) {
    console.error('[Cleanup] Failed to cleanup free history:', error);
    await logJobExecution('cleanup_free_history', 0, Date.now() - startTime, 'failed', error.message);
  }
}

// ============================================================================
// JOB 3: Hard Delete Soft-Deleted Dumps (90-day retention)
// ============================================================================

/**
 * Permanently delete soft-deleted dumps older than 90 days
 * Runs: Weekly on Sunday at 3 AM
 * Impact: GDPR compliance, reduces database size
 */
async function hardDeleteOldDumps(): Promise<void> {
  const startTime = Date.now();
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

  try {
    const result = await db
      .delete(dumps)
      .where(
        and(
          lt(dumps.deletedAt, ninetyDaysAgo),
          sql`${dumps.deletedAt} IS NOT NULL`
        )
      )
      .returning({ id: dumps.id });

    const count = result.length;
    const duration = Date.now() - startTime;

    console.log(`[Cleanup] Hard-deleted ${count} dumps (90-day retention) in ${duration}ms`);

    await logJobExecution('hard_delete_dumps', count, duration, 'success');
  } catch (error) {
    console.error('[Cleanup] Failed to hard delete dumps:', error);
    await logJobExecution('hard_delete_dumps', 0, Date.now() - startTime, 'failed', error.message);
  }
}

// ============================================================================
// JOB 4: Stripe Events Cleanup (30-day retention)
// ============================================================================

/**
 * Delete processed Stripe events older than 30 days
 * Runs: Daily at 4 AM
 * Impact: Reduces stripe_events table size (idempotency only needs recent events)
 */
async function cleanupStripeEvents(): Promise<void> {
  const startTime = Date.now();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  try {
    const result = await db
      .delete(stripeEvents)
      .where(lt(stripeEvents.processedAt, thirtyDaysAgo))
      .returning({ id: stripeEvents.id });

    const count = result.length;
    const duration = Date.now() - startTime;

    console.log(`[Cleanup] Deleted ${count} Stripe events in ${duration}ms`);

    await logJobExecution('cleanup_stripe_events', count, duration, 'success');
  } catch (error) {
    console.error('[Cleanup] Failed to cleanup Stripe events:', error);
    await logJobExecution('cleanup_stripe_events', 0, Date.now() - startTime, 'failed', error.message);
  }
}

// ============================================================================
// JOB 5: Subscription Status Sync
// ============================================================================

/**
 * Sync subscription statuses with Stripe (catch any missed webhooks)
 * Runs: Daily at 5 AM
 * Impact: Ensures data consistency
 */
async function syncSubscriptionStatuses(): Promise<void> {
  const startTime = Date.now();

  try {
    // Get all users with Stripe customer IDs
    const usersWithSubscriptions = await db
      .select()
      .from(users)
      .where(sql`${users.stripeCustomerId} IS NOT NULL`);

    let syncedCount = 0;

    for (const user of usersWithSubscriptions) {
      try {
        const subscriptions = await stripe.subscriptions.list({
          customer: user.stripeCustomerId!,
          status: 'all',
          limit: 1,
        });

        const subscription = subscriptions.data[0];

        if (!subscription) {
          // No subscription, update to null
          if (user.subscriptionStatus !== null) {
            await db
              .update(users)
              .set({
                subscriptionStatus: null,
                currentPeriodEnd: null,
                trialEndsAt: null,
              })
              .where(eq(users.id, user.id));
            syncedCount++;
          }
          continue;
        }

        // Check if status or period end changed
        const newStatus = subscription.status as 'active' | 'canceled' | 'past_due' | 'trialing';
        const newPeriodEnd = new Date(subscription.current_period_end * 1000);

        if (
          user.subscriptionStatus !== newStatus ||
          user.currentPeriodEnd?.getTime() !== newPeriodEnd.getTime()
        ) {
          await db
            .update(users)
            .set({
              subscriptionStatus: newStatus,
              currentPeriodEnd: newPeriodEnd,
              trialEndsAt: subscription.trial_end
                ? new Date(subscription.trial_end * 1000)
                : null,
            })
            .where(eq(users.id, user.id));

          syncedCount++;
        }
      } catch (error) {
        console.error(`[Sync] Failed to sync user ${user.id}:`, error);
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[Sync] Synced ${syncedCount} subscription statuses in ${duration}ms`);

    await logJobExecution('sync_subscriptions', syncedCount, duration, 'success');
  } catch (error) {
    console.error('[Sync] Failed to sync subscriptions:', error);
    await logJobExecution('sync_subscriptions', 0, Date.now() - startTime, 'failed', error.message);
  }
}

// ============================================================================
// JOB 6: Database Statistics Update
// ============================================================================

/**
 * Update PostgreSQL statistics for query optimization
 * Runs: Daily at 6 AM
 * Impact: Improves query planner decisions
 */
async function updateDatabaseStats(): Promise<void> {
  const startTime = Date.now();

  try {
    // Run ANALYZE on all tables
    await db.execute(sql`ANALYZE users`);
    await db.execute(sql`ANALYZE dumps`);
    await db.execute(sql`ANALYZE sessions`);
    await db.execute(sql`ANALYZE stripe_events`);

    const duration = Date.now() - startTime;
    console.log(`[Maintenance] Updated database statistics in ${duration}ms`);

    await logJobExecution('update_db_stats', 4, duration, 'success');
  } catch (error) {
    console.error('[Maintenance] Failed to update stats:', error);
    await logJobExecution('update_db_stats', 0, Date.now() - startTime, 'failed', error.message);
  }
}

// ============================================================================
// JOB SCHEDULER
// ============================================================================

const JOBS: JobConfig[] = [
  {
    name: 'cleanup_sessions',
    schedule: '0 * * * *', // Every hour
    enabled: true,
    handler: cleanupExpiredSessions,
  },
  {
    name: 'cleanup_free_history',
    schedule: '0 2 * * *', // Daily at 2 AM
    enabled: true,
    handler: cleanupFreeHistory,
  },
  {
    name: 'hard_delete_dumps',
    schedule: '0 3 * * 0', // Weekly on Sunday at 3 AM
    enabled: true,
    handler: hardDeleteOldDumps,
  },
  {
    name: 'cleanup_stripe_events',
    schedule: '0 4 * * *', // Daily at 4 AM
    enabled: true,
    handler: cleanupStripeEvents,
  },
  {
    name: 'sync_subscriptions',
    schedule: '0 5 * * *', // Daily at 5 AM
    enabled: true,
    handler: syncSubscriptionStatuses,
  },
  {
    name: 'update_db_stats',
    schedule: '0 6 * * *', // Daily at 6 AM
    enabled: true,
    handler: updateDatabaseStats,
  },
];

/**
 * Start all cleanup jobs
 */
export function startCleanupJobs(): void {
  console.log('[Jobs] Starting cleanup jobs...');

  for (const job of JOBS) {
    if (!job.enabled) {
      console.log(`[Jobs] Skipping disabled job: ${job.name}`);
      continue;
    }

    cron.schedule(job.schedule, async () => {
      console.log(`[Jobs] Running job: ${job.name}`);
      try {
        await job.handler();
      } catch (error) {
        console.error(`[Jobs] Job ${job.name} failed:`, error);
      }
    });

    console.log(`[Jobs] Scheduled: ${job.name} (${job.schedule})`);
  }

  console.log(`[Jobs] ${JOBS.filter((j) => j.enabled).length} jobs scheduled`);
}

/**
 * Run a job manually (for testing)
 */
export async function runJob(jobName: string): Promise<void> {
  const job = JOBS.find((j) => j.name === jobName);

  if (!job) {
    throw new Error(`Job not found: ${jobName}`);
  }

  console.log(`[Jobs] Running job manually: ${jobName}`);
  await job.handler();
}

// ============================================================================
// JOB LOGGING
// ============================================================================

interface JobLog {
  jobName: string;
  itemsProcessed: number;
  duration: number;
  status: 'success' | 'failed';
  error?: string;
  timestamp: Date;
}

/**
 * Log job execution for monitoring
 */
async function logJobExecution(
  jobName: string,
  itemsProcessed: number,
  duration: number,
  status: 'success' | 'failed',
  error?: string
): Promise<void> {
  // TODO: Send to monitoring service (Sentry, Datadog, etc.)
  const log: JobLog = {
    jobName,
    itemsProcessed,
    duration,
    status,
    error,
    timestamp: new Date(),
  };

  console.log('[Jobs]', JSON.stringify(log));

  // Optional: Store in database for historical tracking
  // await db.insert(jobLogs).values(log);
}

// ============================================================================
// MANUAL CLEANUP UTILITIES
// ============================================================================

/**
 * Manually cleanup all data for a user (GDPR right to deletion)
 */
export async function deleteUserData(userId: string): Promise<void> {
  console.log(`[Cleanup] Deleting all data for user ${userId}`);

  // 1. Delete dumps (cascade via FK)
  await db.delete(dumps).where(eq(dumps.userId, userId));

  // 2. Cancel Stripe subscription
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (user[0]?.stripeCustomerId) {
    try {
      const subscriptions = await stripe.subscriptions.list({
        customer: user[0].stripeCustomerId,
      });

      for (const sub of subscriptions.data) {
        await stripe.subscriptions.cancel(sub.id);
      }
    } catch (error) {
      console.error('[Cleanup] Failed to cancel Stripe subscription:', error);
    }
  }

  // 3. Delete user
  await db.delete(users).where(eq(users.id, userId));

  // 4. Delete sessions
  await db.delete(sessions).where(sql`sess->>'userId' = ${userId}`);

  console.log(`[Cleanup] Deleted all data for user ${userId}`);
}

/**
 * Export user data (GDPR right to data portability)
 */
export async function exportUserData(userId: string): Promise<any> {
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user[0]) {
    throw new Error('User not found');
  }

  const userDumps = await db
    .select()
    .from(dumps)
    .where(and(eq(dumps.userId, userId), isNull(dumps.deletedAt)));

  return {
    user: {
      id: user[0].id,
      email: user[0].email,
      firstName: user[0].firstName,
      lastName: user[0].lastName,
      subscriptionStatus: user[0].subscriptionStatus,
      createdAt: user[0].createdAt,
    },
    dumps: userDumps.map((d) => ({
      id: d.id,
      content: d.content,
      energyLevel: d.energyLevel,
      processedAction: d.processedAction,
      actionPath: d.actionPath,
      duration: d.duration,
      completed: d.completed,
      createdAt: d.createdAt,
    })),
    exportedAt: new Date().toISOString(),
  };
}

// ============================================================================
// CRON SCHEDULE REFERENCE
// ============================================================================

/*
Cron format: * * * * * *
             | | | | | |
             | | | | | day of week (0-7, Sunday=0 or 7)
             | | | | month (1-12)
             | | | day of month (1-31)
             | | hour (0-23)
             | minute (0-59)
             second (0-59, optional)

Examples:
- '0 * * * *'      : Every hour at :00
- '0 0 * * *'      : Daily at midnight
- '0 2 * * *'      : Daily at 2 AM
- '0 0 * * 0'      : Weekly on Sunday at midnight
- '*/15 * * * *'   : Every 15 minutes
- '0 */6 * * *'    : Every 6 hours
*/
