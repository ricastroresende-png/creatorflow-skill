// Database Schema - Dump.do
// PostgreSQL via Drizzle ORM + Neon

import { pgTable, varchar, text, integer, boolean, timestamp, serial, json, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

// ============================================================================
// USERS TABLE
// ============================================================================

export const users = pgTable('users', {
  // Replit OIDC user ID
  id: varchar('id', { length: 255 }).primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  firstName: varchar('first_name', { length: 255 }),
  lastName: varchar('last_name', { length: 255 }),
  profileImageUrl: varchar('profile_image_url', { length: 512 }),

  // Stripe fields
  stripeCustomerId: varchar('stripe_customer_id', { length: 255 }).unique(),
  subscriptionStatus: varchar('subscription_status', { length: 50 })
    .$type<'active' | 'canceled' | 'past_due' | 'trialing' | null>(),
  subscriptionPriceId: varchar('subscription_price_id', { length: 255 }),

  // ✅ FIXED: Added subscription period tracking
  currentPeriodEnd: timestamp('current_period_end'),
  trialEndsAt: timestamp('trial_ends_at'),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  // Index for Stripe lookups
  stripeCustomerIdx: index('users_stripe_customer_idx').on(table.stripeCustomerId),
}));

// Zod schemas for validation
export const insertUserSchema = createInsertSchema(users);
export const selectUserSchema = createSelectSchema(users);
export type User = z.infer<typeof selectUserSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;

// ============================================================================
// DUMPS TABLE
// ============================================================================

export const dumps = pgTable('dumps', {
  id: serial('id').primaryKey(),
  userId: varchar('user_id', { length: 255 }).notNull().references(() => users.id, { onDelete: 'cascade' }),

  // Dump content
  content: text('content').notNull(),

  // User-selected energy level
  energyLevel: varchar('energy_level', { length: 10 })
    .$type<'LOW' | 'MEDIUM' | 'HIGH'>()
    .notNull(),

  // AI-processed fields
  processedAction: text('processed_action'),
  actionPath: varchar('action_path', { length: 20 })
    .$type<'quick_win' | 'structural' | 'delegate'>(),
  duration: integer('duration'), // minutes

  // Status fields
  completed: boolean('completed').default(false).notNull(),
  safetyFlagged: boolean('safety_flagged').default(false).notNull(),

  // ✅ FIXED: Added soft delete for free tier cleanup
  deletedAt: timestamp('deleted_at'),

  // Timestamps
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  // ✅ FIXED: Composite index for user history queries (most recent first)
  userCreatedIdx: index('dumps_user_created_idx').on(table.userId, table.createdAt.desc()),

  // Index for finding non-deleted dumps
  userActiveIdx: index('dumps_user_active_idx').on(table.userId, table.deletedAt),
}));

export const insertDumpSchema = createInsertSchema(dumps);
export const selectDumpSchema = createSelectSchema(dumps);
export type Dump = z.infer<typeof selectDumpSchema>;
export type InsertDump = z.infer<typeof insertDumpSchema>;

// ============================================================================
// SESSIONS TABLE (express-session store)
// ============================================================================

export const sessions = pgTable('sessions', {
  sid: varchar('sid', { length: 255 }).primaryKey(),
  sess: json('sess').notNull(),
  expire: timestamp('expire').notNull(),
}, (table) => ({
  // Index for session cleanup job
  expireIdx: index('sessions_expire_idx').on(table.expire),
}));

// ============================================================================
// STRIPE EVENTS TABLE (webhook idempotency)
// ============================================================================

export const stripeEvents = pgTable('stripe_events', {
  id: varchar('id', { length: 255 }).primaryKey(), // Stripe event ID
  type: varchar('type', { length: 100 }).notNull(),
  data: json('data').notNull(),
  processedAt: timestamp('processed_at').defaultNow().notNull(),
}, (table) => ({
  // Index for finding events by type
  typeIdx: index('stripe_events_type_idx').on(table.type),
  processedIdx: index('stripe_events_processed_idx').on(table.processedAt),
}));

export const insertStripeEventSchema = createInsertSchema(stripeEvents);
export const selectStripeEventSchema = createSelectSchema(stripeEvents);
export type StripeEvent = z.infer<typeof selectStripeEventSchema>;

// ============================================================================
// HELPER QUERIES
// ============================================================================

// Get active (non-deleted) dumps for a user
export const getActiveDumpsQuery = (userId: string) => ({
  where: (dumps: typeof dumps) =>
    and(
      eq(dumps.userId, userId),
      isNull(dumps.deletedAt)
    )
});

// Get dumps created today
export const getTodayDumpsQuery = (userId: string) => ({
  where: (dumps: typeof dumps) =>
    and(
      eq(dumps.userId, userId),
      isNull(dumps.deletedAt),
      gte(dumps.createdAt, startOfDay(new Date()))
    )
});

// Check if subscription is active (including trial)
export function hasActiveSubscription(user: User): boolean {
  if (!user.subscriptionStatus) return false;

  const activeStatuses = ['active', 'trialing'];
  if (!activeStatuses.includes(user.subscriptionStatus)) return false;

  // For canceled subscriptions, check if still in billing period
  if (user.subscriptionStatus === 'canceled' && user.currentPeriodEnd) {
    return new Date() < user.currentPeriodEnd;
  }

  return true;
}

// Check if user is in trial
export function isInTrial(user: User): boolean {
  return user.subscriptionStatus === 'trialing' &&
         user.trialEndsAt !== null &&
         new Date() < user.trialEndsAt;
}

// Get days remaining in trial
export function getTrialDaysRemaining(user: User): number | null {
  if (!isInTrial(user) || !user.trialEndsAt) return null;

  const now = new Date();
  const trialEnd = new Date(user.trialEndsAt);
  const diffTime = trialEnd.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  return Math.max(0, diffDays);
}
