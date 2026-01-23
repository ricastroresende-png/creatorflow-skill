// Observability & Error Tracking - Dump.do
// CRITICAL: Required for production (not optional)

import * as Sentry from '@sentry/node';
import { ProfilingIntegration } from '@sentry/profiling-node';
import type { Request, Response, NextFunction } from 'express';

// ============================================================================
// SENTRY INITIALIZATION
// ============================================================================

export function initializeSentry(app: Express.Application): void {
  if (!process.env.SENTRY_DSN) {
    console.warn('⚠️  SENTRY_DSN not set - error tracking disabled');
    return;
  }

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',

    // Performance monitoring
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    profilesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

    integrations: [
      // HTTP tracking
      new Sentry.Integrations.Http({ tracing: true }),

      // Express integration
      new Sentry.Integrations.Express({ app }),

      // Profiling (CPU usage, memory leaks)
      new ProfilingIntegration(),
    ],

    // Sensitive data filtering
    beforeSend(event) {
      // Remove PII from errors
      if (event.request) {
        delete event.request.cookies;

        // Remove sensitive headers
        if (event.request.headers) {
          delete event.request.headers['authorization'];
          delete event.request.headers['cookie'];
        }
      }

      // Remove email from user context (GDPR)
      if (event.user && event.user.email) {
        event.user.email = event.user.email.replace(/(.{2}).*(@.*)/, '$1***$2');
      }

      return event;
    },
  });

  console.log('✅ Sentry initialized');
}

// ============================================================================
// EXPRESS MIDDLEWARE
// ============================================================================

/**
 * Attach Sentry request handler (must be first middleware)
 */
export function sentryRequestHandler() {
  return Sentry.Handlers.requestHandler();
}

/**
 * Attach Sentry tracing middleware
 */
export function sentryTracingHandler() {
  return Sentry.Handlers.tracingHandler();
}

/**
 * Attach Sentry error handler (must be before other error handlers)
 */
export function sentryErrorHandler() {
  return Sentry.Handlers.errorHandler({
    shouldHandleError(error) {
      // Only send 5xx errors to Sentry
      // 4xx are user errors, not bugs
      return error.status === undefined || error.status >= 500;
    },
  });
}

// ============================================================================
// STRUCTURED LOGGING
// ============================================================================

interface LogContext {
  userId?: string;
  endpoint?: string;
  duration?: number;
  metadata?: Record<string, any>;
}

export const logger = {
  /**
   * Info level - normal operations
   */
  info(message: string, context?: LogContext): void {
    const log = {
      level: 'info',
      message,
      timestamp: new Date().toISOString(),
      ...context,
    };

    console.log(JSON.stringify(log));

    // Send to Sentry as breadcrumb
    Sentry.addBreadcrumb({
      category: 'log',
      message,
      level: 'info',
      data: context,
    });
  },

  /**
   * Warning level - potential issues
   */
  warn(message: string, context?: LogContext): void {
    const log = {
      level: 'warn',
      message,
      timestamp: new Date().toISOString(),
      ...context,
    };

    console.warn(JSON.stringify(log));

    Sentry.captureMessage(message, {
      level: 'warning',
      tags: context,
    });
  },

  /**
   * Error level - something went wrong
   */
  error(message: string, error: Error, context?: LogContext): void {
    const log = {
      level: 'error',
      message,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
      timestamp: new Date().toISOString(),
      ...context,
    };

    console.error(JSON.stringify(log));

    Sentry.captureException(error, {
      tags: context,
    });
  },
};

// ============================================================================
// STRIPE WEBHOOK MONITORING (CRITICAL)
// ============================================================================

/**
 * Log and monitor Stripe webhook events
 * CRITICAL: Webhook failures = lost revenue
 */
export async function logStripeWebhook(
  event: Stripe.Event,
  status: 'received' | 'processed' | 'failed',
  error?: Error
): Promise<void> {
  const context = {
    webhook: 'stripe',
    eventId: event.id,
    eventType: event.type,
    status,
  };

  if (status === 'received') {
    logger.info(`Stripe webhook received: ${event.type}`, context);
  } else if (status === 'processed') {
    logger.info(`Stripe webhook processed: ${event.type}`, context);
  } else if (status === 'failed' && error) {
    logger.error(`Stripe webhook failed: ${event.type}`, error, context);

    // CRITICAL: Alert on subscription webhook failures
    if (event.type.startsWith('customer.subscription')) {
      await sendCriticalAlert({
        title: '🚨 Stripe Subscription Webhook Failed',
        message: `Event ${event.id} (${event.type}) failed to process`,
        error: error.message,
        eventData: event.data.object,
      });
    }
  }
}

/**
 * Log OpenAI API usage for cost tracking
 */
export async function logOpenAIUsage(
  userId: string,
  model: string,
  tokensUsed: number,
  cost: number
): Promise<void> {
  const context = {
    userId,
    model,
    tokensUsed,
    cost,
  };

  logger.info('OpenAI API call', context);

  // Send to analytics (for cost tracking dashboard)
  Sentry.addBreadcrumb({
    category: 'openai',
    message: `Used ${tokensUsed} tokens`,
    level: 'info',
    data: context,
  });

  // Alert if single request costs > $0.10 (potential abuse)
  if (cost > 0.1) {
    logger.warn('High OpenAI cost detected', context);
  }
}

// ============================================================================
// CRITICAL ALERTS (Slack/PagerDuty integration)
// ============================================================================

interface Alert {
  title: string;
  message: string;
  error?: string;
  eventData?: any;
}

/**
 * Send critical alerts to Slack/PagerDuty
 * Use for: payment failures, webhook errors, high error rates
 */
export async function sendCriticalAlert(alert: Alert): Promise<void> {
  // Log to Sentry
  Sentry.captureMessage(`CRITICAL: ${alert.title}`, {
    level: 'fatal',
    tags: { type: 'critical_alert' },
    extra: alert,
  });

  // Send to Slack (if configured)
  if (process.env.SLACK_WEBHOOK_URL) {
    try {
      await fetch(process.env.SLACK_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `*${alert.title}*\n${alert.message}`,
          attachments: [
            {
              color: 'danger',
              fields: [
                {
                  title: 'Error',
                  value: alert.error || 'Unknown',
                  short: false,
                },
                {
                  title: 'Timestamp',
                  value: new Date().toISOString(),
                  short: true,
                },
              ],
            },
          ],
        }),
      });
    } catch (err) {
      console.error('Failed to send Slack alert:', err);
    }
  }
}

// ============================================================================
// PERFORMANCE MONITORING
// ============================================================================

/**
 * Middleware to track endpoint performance
 */
export function performanceMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const startTime = Date.now();

  // Track response
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const endpoint = `${req.method} ${req.path}`;

    // Log slow requests (> 1s)
    if (duration > 1000) {
      logger.warn('Slow endpoint detected', {
        endpoint,
        duration,
        userId: req.session?.user?.id,
      });
    }

    // Send metrics to Sentry
    const transaction = Sentry.getCurrentHub().getScope()?.getTransaction();
    if (transaction) {
      transaction.setMeasurement('duration', duration, 'millisecond');
      transaction.setTag('endpoint', endpoint);
      transaction.setTag('status', res.statusCode.toString());
    }
  });

  next();
}

// ============================================================================
// HEALTH CHECK ENDPOINT
// ============================================================================

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: {
    database: 'ok' | 'error';
    redis: 'ok' | 'error';
    openai: 'ok' | 'error';
    stripe: 'ok' | 'error';
  };
  uptime: number;
  version: string;
  timestamp: string;
}

/**
 * Health check with dependency monitoring
 */
export async function getHealthStatus(): Promise<HealthStatus> {
  const checks = {
    database: 'ok' as 'ok' | 'error',
    redis: 'ok' as 'ok' | 'error',
    openai: 'ok' as 'ok' | 'error',
    stripe: 'ok' as 'ok' | 'error',
  };

  // Check database
  try {
    await db.execute(sql`SELECT 1`);
  } catch {
    checks.database = 'error';
  }

  // Check Redis
  try {
    await redis.ping();
  } catch {
    checks.redis = 'error';
  }

  // Check OpenAI (simple test)
  try {
    await openai.models.list();
  } catch {
    checks.openai = 'error';
  }

  // Check Stripe
  try {
    await stripe.balance.retrieve();
  } catch {
    checks.stripe = 'error';
  }

  // Determine overall status
  const hasErrors = Object.values(checks).some((status) => status === 'error');
  const allErrors = Object.values(checks).every((status) => status === 'error');

  return {
    status: allErrors ? 'unhealthy' : hasErrors ? 'degraded' : 'healthy',
    checks,
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0',
    timestamp: new Date().toISOString(),
  };
}

// ============================================================================
// USAGE EXAMPLE
// ============================================================================

/*
// server/index.ts
import { initializeSentry, sentryRequestHandler, sentryTracingHandler, sentryErrorHandler, performanceMiddleware, logger } from './security/observability';

// 1. Initialize Sentry (first thing)
initializeSentry(app);

// 2. Add request handlers (must be first middleware)
app.use(sentryRequestHandler());
app.use(sentryTracingHandler());

// 3. Add performance tracking
app.use(performanceMiddleware);

// ... your routes ...

// 4. Add error handler (must be after routes, before other error handlers)
app.use(sentryErrorHandler());

// 5. Use structured logging
logger.info('Server started', { port: 3000 });

// server/routes.ts
import { logger, logStripeWebhook, sendCriticalAlert } from './security/observability';

app.post('/api/stripe/webhook', async (req, res) => {
  const event = req.body as Stripe.Event;

  try {
    await logStripeWebhook(event, 'received');

    // Process webhook
    await handleWebhook(event);

    await logStripeWebhook(event, 'processed');
    res.json({ received: true });
  } catch (error) {
    await logStripeWebhook(event, 'failed', error);

    // Send critical alert for subscription webhooks
    if (event.type.startsWith('customer.subscription')) {
      await sendCriticalAlert({
        title: 'Stripe Subscription Webhook Failed',
        message: `Event ${event.id} failed`,
        error: error.message,
        eventData: event.data.object,
      });
    }

    throw error;
  }
});

// Health check endpoint
app.get('/health', async (req, res) => {
  const health = await getHealthStatus();
  const statusCode = health.status === 'healthy' ? 200 : health.status === 'degraded' ? 200 : 503;
  res.status(statusCode).json(health);
});
*/
