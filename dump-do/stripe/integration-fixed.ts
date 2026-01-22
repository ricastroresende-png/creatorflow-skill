// Stripe Integration - Dump.do (FIXED VERSION)
// ✅ Addresses race condition in webhook idempotency

import Stripe from 'stripe';
import { db } from '../database/client';
import { users, stripeEvents } from '../database/schema';
import { eq, sql } from 'drizzle-orm';
import { logger, logStripeWebhook } from '../security/observability';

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

const TRIAL_PERIOD_DAYS = 7;

// ============================================================================
// ✅ FIX #1: IDEMPOTENT WEBHOOK PROCESSING
// ============================================================================

/**
 * Process webhook with GUARANTEED idempotency
 * Uses unique constraint at database level to prevent race conditions
 */
export async function handleWebhookIdempotent(event: Stripe.Event): Promise<void> {
  await logStripeWebhook(event, 'received');

  try {
    // ✅ Try to insert event (will fail if already processed)
    await db.insert(stripeEvents).values({
      id: event.id,
      type: event.type,
      data: event.data.object,
    });

    // If we got here, this is the first time processing this event
    logger.info('Processing new Stripe event', {
      eventId: event.id,
      type: event.type,
    });

    // Process the event
    await processWebhookEvent(event);

    await logStripeWebhook(event, 'processed');
  } catch (error: any) {
    // Check if error is due to duplicate key (event already processed)
    if (isDuplicateKeyError(error)) {
      logger.info('Webhook already processed (idempotent skip)', {
        eventId: event.id,
        type: event.type,
      });
      return; // Return 200 OK to Stripe
    }

    // Real error - log and rethrow
    await logStripeWebhook(event, 'failed', error);
    throw error;
  }
}

/**
 * Check if error is a duplicate key constraint violation
 */
function isDuplicateKeyError(error: any): boolean {
  // PostgreSQL
  if (error.code === '23505') return true;

  // Drizzle ORM
  if (error.message?.includes('duplicate key')) return true;
  if (error.message?.includes('unique constraint')) return true;

  return false;
}

/**
 * Route event to appropriate handler
 */
async function processWebhookEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
      break;

    case 'customer.subscription.created':
      await handleSubscriptionCreated(event.data.object as Stripe.Subscription);
      break;

    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
      break;

    case 'invoice.payment_failed':
      await handlePaymentFailed(event.data.object as Stripe.Invoice);
      break;

    case 'invoice.payment_succeeded':
      await handlePaymentSucceeded(event.data.object as Stripe.Invoice);
      break;

    default:
      logger.info(`Unhandled event type: ${event.type}`);
  }
}

// ============================================================================
// ✅ FIX #2: ROBUST USER LOOKUP
// ============================================================================

/**
 * Get user ID from Stripe metadata with fallback
 */
async function getUserIdFromStripeObject(
  stripeObject: Stripe.Subscription | Stripe.Checkout.Session | Stripe.Invoice
): Promise<string | null> {
  // Try metadata first (most reliable)
  if ('metadata' in stripeObject && stripeObject.metadata?.userId) {
    return stripeObject.metadata.userId;
  }

  // For checkout sessions, check subscription metadata
  if (stripeObject.object === 'checkout.session') {
    const session = stripeObject as Stripe.Checkout.Session;
    if (session.subscription) {
      const subscription = await stripe.subscriptions.retrieve(
        session.subscription as string
      );
      if (subscription.metadata?.userId) {
        return subscription.metadata.userId;
      }
    }
  }

  // Fallback: lookup by customer ID
  const customerId =
    'customer' in stripeObject
      ? (stripeObject.customer as string)
      : null;

  if (customerId) {
    const user = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.stripeCustomerId, customerId))
      .limit(1);

    if (user[0]) {
      return user[0].id;
    }
  }

  return null;
}

// ============================================================================
// WEBHOOK EVENT HANDLERS
// ============================================================================

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session
): Promise<void> {
  const userId = await getUserIdFromStripeObject(session);

  if (!userId) {
    logger.error('No userId found in checkout session', new Error('Missing userId'), {
      sessionId: session.id,
    });
    return;
  }

  const subscriptionId = session.subscription as string;
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);

  // ✅ Add userId to subscription metadata if missing
  if (!subscription.metadata?.userId) {
    await stripe.subscriptions.update(subscription.id, {
      metadata: { userId },
    });
  }

  await updateUserSubscription(userId, subscription);
}

async function handleSubscriptionCreated(
  subscription: Stripe.Subscription
): Promise<void> {
  const userId = await getUserIdFromStripeObject(subscription);

  if (!userId) {
    logger.error('No userId in subscription metadata', new Error('Missing userId'), {
      subscriptionId: subscription.id,
    });
    return;
  }

  await updateUserSubscription(userId, subscription);
}

async function handleSubscriptionUpdated(
  subscription: Stripe.Subscription
): Promise<void> {
  const userId = await getUserIdFromStripeObject(subscription);

  if (!userId) {
    logger.error('No userId in subscription metadata', new Error('Missing userId'), {
      subscriptionId: subscription.id,
    });
    return;
  }

  await updateUserSubscription(userId, subscription);

  // ✅ Log trial → active transition (important for analytics)
  const previousAttributes = subscription.previous_attributes;
  if (previousAttributes?.status === 'trialing' && subscription.status === 'active') {
    logger.info('Trial converted to paid subscription', {
      userId,
      subscriptionId: subscription.id,
    });
  }
}

async function handleSubscriptionDeleted(
  subscription: Stripe.Subscription
): Promise<void> {
  const userId = await getUserIdFromStripeObject(subscription);

  if (!userId) {
    logger.error('No userId in subscription metadata', new Error('Missing userId'), {
      subscriptionId: subscription.id,
    });
    return;
  }

  await db
    .update(users)
    .set({
      subscriptionStatus: 'canceled',
      currentPeriodEnd: null,
      trialEndsAt: null,
    })
    .where(eq(users.id, userId));

  logger.info('Subscription canceled', { userId, subscriptionId: subscription.id });
}

async function handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  const customerId = invoice.customer as string;

  const user = await db
    .select()
    .from(users)
    .where(eq(users.stripeCustomerId, customerId))
    .limit(1);

  if (!user[0]) {
    logger.error('User not found for payment failure', new Error('User not found'), {
      customerId,
    });
    return;
  }

  await db
    .update(users)
    .set({ subscriptionStatus: 'past_due' })
    .where(eq(users.id, user[0].id));

  logger.warn('Payment failed', {
    userId: user[0].id,
    invoiceId: invoice.id,
    amountDue: invoice.amount_due,
  });

  // TODO: Send email to user about payment failure
}

async function handlePaymentSucceeded(invoice: Stripe.Invoice): Promise<void> {
  const customerId = invoice.customer as string;

  const user = await db
    .select()
    .from(users)
    .where(eq(users.stripeCustomerId, customerId))
    .limit(1);

  if (!user[0]) {
    return;
  }

  // Reactivate if was past_due
  if (user[0].subscriptionStatus === 'past_due') {
    const subscriptionId = invoice.subscription as string;
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);

    await updateUserSubscription(user[0].id, subscription);

    logger.info('Payment recovered', {
      userId: user[0].id,
      invoiceId: invoice.id,
    });
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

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

  logger.info('Subscription updated', {
    userId,
    status,
    trialEndsAt: trialEndsAt?.toISOString() || 'none',
  });
}

// ============================================================================
// CHECKOUT & PORTAL (unchanged, but with better error handling)
// ============================================================================

export async function createCheckoutSession(
  userId: string,
  priceId: string,
  successUrl: string,
  cancelUrl: string
): Promise<{ url: string; sessionId: string }> {
  const user = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  if (!user[0]) {
    throw new Error('User not found');
  }

  if (['active', 'trialing'].includes(user[0].subscriptionStatus || '')) {
    throw new Error('User already has active subscription');
  }

  let customerId = user[0].stripeCustomerId;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user[0].email,
      name: `${user[0].firstName} ${user[0].lastName}`.trim(),
      metadata: { userId },
    });

    customerId = customer.id;

    await db
      .update(users)
      .set({ stripeCustomerId: customerId })
      .where(eq(users.id, userId));
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: {
      trial_period_days: TRIAL_PERIOD_DAYS,
      metadata: { userId }, // ✅ Ensure userId is in metadata
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
    allow_promotion_codes: true,
    billing_address_collection: 'auto',
  });

  if (!session.url) {
    throw new Error('Failed to create checkout session');
  }

  logger.info('Checkout session created', {
    userId,
    sessionId: session.id,
    priceId,
  });

  return { url: session.url, sessionId: session.id };
}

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
// WEBHOOK SIGNATURE VERIFICATION
// ============================================================================

export function verifyWebhookSignature(
  payload: string | Buffer,
  signature: string
): Stripe.Event {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

  try {
    return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch (error: any) {
    logger.error('Webhook signature verification failed', error);
    throw new Error(`Webhook signature verification failed: ${error.message}`);
  }
}
