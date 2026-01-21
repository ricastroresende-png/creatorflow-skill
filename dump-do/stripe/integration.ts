// Stripe Integration - Dump.do
// Handles subscriptions, checkout, webhooks, and idempotency

import Stripe from 'stripe';
import { db } from '../database/client';
import { users, stripeEvents } from '../database/schema';
import { eq } from 'drizzle-orm';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2024-12-18.acacia',
  typescript: true,
});

// ============================================================================
// PRICE IDs (from Stripe Dashboard)
// ============================================================================

export const PRICES = {
  monthly: process.env.STRIPE_PRICE_ID_MONTHLY!,
  yearly: process.env.STRIPE_PRICE_ID_YEARLY!,
} as const;

// Trial period: 7 days
const TRIAL_PERIOD_DAYS = 7;

// ============================================================================
// CHECKOUT SESSION
// ============================================================================

/**
 * Create Stripe Checkout session for new subscription
 * Includes 7-day free trial
 */
export async function createCheckoutSession(
  userId: string,
  priceId: string,
  successUrl: string,
  cancelUrl: string
): Promise<{ url: string; sessionId: string }> {
  // Get or create Stripe customer
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user[0]) {
    throw new Error('User not found');
  }

  // Check if user already has active subscription
  if (['active', 'trialing'].includes(user[0].subscriptionStatus || '')) {
    throw new Error('User already has active subscription');
  }

  let customerId = user[0].stripeCustomerId;

  // Create Stripe customer if doesn't exist
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user[0].email,
      name: `${user[0].firstName} ${user[0].lastName}`.trim(),
      metadata: {
        userId: userId,
      },
    });

    customerId = customer.id;

    // Save customer ID to database
    await db
      .update(users)
      .set({ stripeCustomerId: customerId })
      .where(eq(users.id, userId));
  }

  // Create checkout session
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    subscription_data: {
      trial_period_days: TRIAL_PERIOD_DAYS,
      metadata: {
        userId: userId,
      },
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
    allow_promotion_codes: true,
    billing_address_collection: 'auto',
  });

  if (!session.url) {
    throw new Error('Failed to create checkout session');
  }

  return {
    url: session.url,
    sessionId: session.id,
  };
}

// ============================================================================
// CUSTOMER PORTAL
// ============================================================================

/**
 * Create Stripe Customer Portal session
 * Allows users to manage subscription, update payment method, etc.
 */
export async function createPortalSession(
  userId: string,
  returnUrl: string
): Promise<{ url: string }> {
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user[0] || !user[0].stripeCustomerId) {
    throw new Error('User does not have Stripe customer');
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: user[0].stripeCustomerId,
    return_url: returnUrl,
  });

  return { url: session.url };
}

// ============================================================================
// WEBHOOK HANDLING
// ============================================================================

/**
 * Verify webhook signature
 */
export function verifyWebhookSignature(
  payload: string | Buffer,
  signature: string
): Stripe.Event {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

  try {
    return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch (error) {
    throw new Error(`Webhook signature verification failed: ${error.message}`);
  }
}

/**
 * Check if event was already processed (idempotency)
 */
async function isEventProcessed(eventId: string): Promise<boolean> {
  const existing = await db
    .select()
    .from(stripeEvents)
    .where(eq(stripeEvents.id, eventId))
    .limit(1);

  return existing.length > 0;
}

/**
 * Mark event as processed
 */
async function markEventProcessed(
  eventId: string,
  eventType: string,
  data: any
): Promise<void> {
  await db.insert(stripeEvents).values({
    id: eventId,
    type: eventType,
    data: data,
  });
}

/**
 * Main webhook handler
 * Handles all subscription lifecycle events
 */
export async function handleWebhook(event: Stripe.Event): Promise<void> {
  // Check idempotency
  if (await isEventProcessed(event.id)) {
    console.log(`Event ${event.id} already processed, skipping`);
    return;
  }

  console.log(`Processing webhook event: ${event.type} (${event.id})`);

  try {
    switch (event.type) {
      // Checkout completed - subscription created with trial
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      // Subscription created (after checkout)
      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object as Stripe.Subscription);
        break;

      // Subscription updated (trial → active, plan change, etc.)
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;

      // Subscription deleted (canceled)
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;

      // Payment failed
      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;

      // Payment succeeded
      case 'invoice.payment_succeeded':
        await handlePaymentSucceeded(event.data.object as Stripe.Invoice);
        break;

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    // Mark event as processed
    await markEventProcessed(event.id, event.type, event.data.object);

    console.log(`Successfully processed event: ${event.id}`);
  } catch (error) {
    console.error(`Error processing webhook ${event.id}:`, error);
    throw error; // Re-throw to signal failure to Stripe
  }
}

// ============================================================================
// WEBHOOK EVENT HANDLERS
// ============================================================================

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session
): Promise<void> {
  const userId = session.subscription_data?.metadata?.userId || session.metadata?.userId;

  if (!userId) {
    console.error('No userId in checkout session metadata');
    return;
  }

  const subscriptionId = session.subscription as string;

  // Get subscription details
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  await updateUserSubscription(userId, subscription);
}

async function handleSubscriptionCreated(
  subscription: Stripe.Subscription
): Promise<void> {
  const userId = subscription.metadata.userId;

  if (!userId) {
    console.error('No userId in subscription metadata');
    return;
  }

  await updateUserSubscription(userId, subscription);
}

async function handleSubscriptionUpdated(
  subscription: Stripe.Subscription
): Promise<void> {
  const userId = subscription.metadata.userId;

  if (!userId) {
    console.error('No userId in subscription metadata');
    return;
  }

  await updateUserSubscription(userId, subscription);
}

async function handleSubscriptionDeleted(
  subscription: Stripe.Subscription
): Promise<void> {
  const userId = subscription.metadata.userId;

  if (!userId) {
    console.error('No userId in subscription metadata');
    return;
  }

  // Set subscription status to canceled
  await db
    .update(users)
    .set({
      subscriptionStatus: 'canceled',
      currentPeriodEnd: null,
      trialEndsAt: null,
    })
    .where(eq(users.id, userId));

  console.log(`Subscription canceled for user ${userId}`);
}

async function handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  const customerId = invoice.customer as string;

  // Find user by Stripe customer ID
  const user = await db
    .select()
    .from(users)
    .where(eq(users.stripeCustomerId, customerId))
    .limit(1);

  if (!user[0]) {
    console.error(`User not found for customer ${customerId}`);
    return;
  }

  // Update subscription status to past_due
  await db
    .update(users)
    .set({ subscriptionStatus: 'past_due' })
    .where(eq(users.id, user[0].id));

  console.log(`Payment failed for user ${user[0].id}`);

  // TODO: Send email notification to user
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<void> {
  const customerId = invoice.customer as string;

  // Find user by Stripe customer ID
  const user = await db
    .select()
    .from(users)
    .where(eq(users.stripeCustomerId, customerId))
    .limit(1);

  if (!user[0]) {
    console.error(`User not found for customer ${customerId}`);
    return;
  }

  // If was past_due, reactivate
  if (user[0].subscriptionStatus === 'past_due') {
    const subscriptionId = invoice.subscription as string;
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);

    await updateUserSubscription(user[0].id, subscription);

    console.log(`Payment recovered for user ${user[0].id}`);
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Update user subscription status in database
 */
async function updateUserSubscription(
  userId: string,
  subscription: Stripe.Subscription
): Promise<void> {
  const status = subscription.status as
    | 'active'
    | 'canceled'
    | 'past_due'
    | 'trialing';

  const currentPeriodEnd = new Date(subscription.current_period_end * 1000);

  // Calculate trial end date
  let trialEndsAt: Date | null = null;
  if (subscription.status === 'trialing' && subscription.trial_end) {
    trialEndsAt = new Date(subscription.trial_end * 1000);
  }

  await db
    .update(users)
    .set({
      subscriptionStatus: status,
      subscriptionPriceId: subscription.items.data[0]?.price.id || null,
      currentPeriodEnd,
      trialEndsAt,
    })
    .where(eq(users.id, userId));

  console.log(
    `Updated subscription for user ${userId}: ${status} (trial ends: ${trialEndsAt})`
  );
}

/**
 * Get subscription for user
 */
export async function getUserSubscription(
  userId: string
): Promise<Stripe.Subscription | null> {
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user[0] || !user[0].stripeCustomerId) {
    return null;
  }

  const subscriptions = await stripe.subscriptions.list({
    customer: user[0].stripeCustomerId,
    status: 'all',
    limit: 1,
  });

  return subscriptions.data[0] || null;
}

/**
 * Cancel subscription (at period end)
 */
export async function cancelSubscription(userId: string): Promise<void> {
  const subscription = await getUserSubscription(userId);

  if (!subscription) {
    throw new Error('No active subscription found');
  }

  await stripe.subscriptions.update(subscription.id, {
    cancel_at_period_end: true,
  });

  // Update status to canceled but keep currentPeriodEnd
  // User can still access Pro features until period ends
  await db
    .update(users)
    .set({ subscriptionStatus: 'canceled' })
    .where(eq(users.id, userId));

  console.log(`Scheduled cancellation for user ${userId} at period end`);
}

/**
 * Reactivate canceled subscription (before period end)
 */
export async function reactivateSubscription(userId: string): Promise<void> {
  const subscription = await getUserSubscription(userId);

  if (!subscription || !subscription.cancel_at_period_end) {
    throw new Error('No scheduled cancellation found');
  }

  await stripe.subscriptions.update(subscription.id, {
    cancel_at_period_end: false,
  });

  await db
    .update(users)
    .set({ subscriptionStatus: 'active' })
    .where(eq(users.id, userId));

  console.log(`Reactivated subscription for user ${userId}`);
}

// ============================================================================
// TESTING HELPERS
// ============================================================================

/**
 * Create test clock for testing trial periods (Stripe test mode only)
 */
export async function createTestClock(): Promise<Stripe.TestHelpers.TestClock> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Test clocks only available in test mode');
  }

  return await stripe.testHelpers.testClocks.create({
    frozen_time: Math.floor(Date.now() / 1000),
    name: 'Dump.do Test Clock',
  });
}

/**
 * Advance test clock to simulate trial end
 */
export async function advanceTestClock(
  clockId: string,
  days: number
): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Test clocks only available in test mode');
  }

  await stripe.testHelpers.testClocks.advance(clockId, {
    frozen_time: Math.floor(Date.now() / 1000) + days * 24 * 60 * 60,
  });
}
