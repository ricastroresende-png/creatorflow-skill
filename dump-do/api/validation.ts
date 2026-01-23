// API Request Validation - Dump.do
// ✅ Runtime validation with Zod
// ✅ Type-safe request handling

import { z } from 'zod';
import type { Request, Response, NextFunction } from 'express';
import { logger } from '../security/observability';

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

/**
 * Create Dump
 * POST /api/dump
 */
export const CreateDumpSchema = z.object({
  content: z
    .string()
    .min(1, 'Content cannot be empty')
    .max(5000, 'Content must be less than 5000 characters')
    .trim()
    .refine(
      (content) => content.split(/\s+/).length >= 3,
      'Content must contain at least 3 words'
    ),

  energyLevel: z.enum(['LOW', 'MEDIUM', 'HIGH'], {
    errorMap: () => ({ message: 'Energy level must be LOW, MEDIUM, or HIGH' }),
  }),
});

export type CreateDumpInput = z.infer<typeof CreateDumpSchema>;

/**
 * Complete Dump
 * PATCH /api/dumps/:id/complete
 */
export const CompleteDumpSchema = z.object({
  completed: z.boolean(),
});

export type CompleteDumpInput = z.infer<typeof CompleteDumpSchema>;

/**
 * Get Dumps (query params)
 * GET /api/dumps
 */
export const GetDumpsQuerySchema = z.object({
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 50))
    .refine((val) => val >= 1 && val <= 100, 'Limit must be between 1 and 100'),

  offset: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 0))
    .refine((val) => val >= 0, 'Offset must be non-negative'),

  completed: z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      return val === 'true';
    }),
});

export type GetDumpsQuery = z.infer<typeof GetDumpsQuerySchema>;

/**
 * Create Checkout Session
 * POST /api/stripe/create-checkout
 */
export const CreateCheckoutSchema = z.object({
  priceId: z.enum(['price_monthly', 'price_yearly'], {
    errorMap: () => ({ message: 'Invalid price ID' }),
  }),

  interval: z.enum(['month', 'year']).optional(),

  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

export type CreateCheckoutInput = z.infer<typeof CreateCheckoutSchema>;

/**
 * Update User Timezone
 * POST /api/user/timezone
 */
export const UpdateTimezoneSchema = z.object({
  timezone: z
    .string()
    .min(1)
    .refine(
      (tz) => {
        try {
          Intl.DateTimeFormat(undefined, { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Invalid timezone' }
    ),
});

export type UpdateTimezoneInput = z.infer<typeof UpdateTimezoneSchema>;

/**
 * Export Dumps (query params)
 * GET /api/export/markdown
 */
export const ExportDumpsQuerySchema = z.object({
  startDate: z
    .string()
    .optional()
    .transform((val) => (val ? new Date(val) : undefined))
    .refine((val) => !val || !isNaN(val.getTime()), 'Invalid start date'),

  endDate: z
    .string()
    .optional()
    .transform((val) => (val ? new Date(val) : undefined))
    .refine((val) => !val || !isNaN(val.getTime()), 'Invalid end date'),
});

export type ExportDumpsQuery = z.infer<typeof ExportDumpsQuerySchema>;

/**
 * Refresh Token
 * POST /api/auth/refresh
 */
export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token required'),
});

export type RefreshTokenInput = z.infer<typeof RefreshTokenSchema>;

/**
 * Logout
 * POST /api/auth/logout
 */
export const LogoutSchema = z.object({
  refreshToken: z.string().optional(),
});

export type LogoutInput = z.infer<typeof LogoutSchema>;

// ============================================================================
// VALIDATION MIDDLEWARE
// ============================================================================

type ValidationTarget = 'body' | 'query' | 'params';

/**
 * Generic validation middleware factory
 */
export function validate<T extends z.ZodType>(
  schema: T,
  target: ValidationTarget = 'body'
) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      // Get data from specified target
      const data = req[target];

      // Validate
      const parsed = await schema.parseAsync(data);

      // Replace request data with validated/transformed data
      req[target] = parsed;

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const formattedErrors = error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
        }));

        logger.warn('Validation failed', {
          endpoint: req.path,
          errors: formattedErrors,
        });

        res.status(400).json({
          error: 'Validation failed',
          code: 'VALIDATION_ERROR',
          issues: formattedErrors,
        });
        return;
      }

      // Unknown error
      logger.error('Validation error', error as Error);
      res.status(500).json({
        error: 'Internal server error',
        code: 'INTERNAL_ERROR',
      });
    }
  };
}

// ============================================================================
// COMMON VALIDATIONS
// ============================================================================

/**
 * Validate MongoDB ObjectId (if you ever switch)
 */
export const ObjectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

/**
 * Validate email
 */
export const EmailSchema = z.string().email('Invalid email address');

/**
 * Validate URL
 */
export const UrlSchema = z.string().url('Invalid URL');

/**
 * Validate positive integer
 */
export const PositiveIntSchema = z.number().int().positive();

/**
 * Validate date range
 */
export const DateRangeSchema = z
  .object({
    startDate: z.date(),
    endDate: z.date(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be after start date',
    path: ['endDate'],
  });

// ============================================================================
// CUSTOM VALIDATORS
// ============================================================================

/**
 * Validate that content doesn't contain offensive words
 */
export function validateSafeContent(content: string): boolean {
  const blockedKeywords = [
    'violence',
    'self-harm',
    'suicide',
    // Add more as needed
  ];

  const lowercaseContent = content.toLowerCase();

  return !blockedKeywords.some((keyword) =>
    lowercaseContent.includes(keyword)
  );
}

/**
 * Schema with custom validation
 */
export const SafeContentSchema = z
  .string()
  .min(1)
  .refine(validateSafeContent, {
    message: 'Content contains blocked keywords',
  });

// ============================================================================
// USAGE IN ROUTES
// ============================================================================

/*
// server/routes.ts
import {
  validate,
  CreateDumpSchema,
  CompleteDumpSchema,
  GetDumpsQuerySchema,
  CreateCheckoutSchema,
  UpdateTimezoneSchema,
} from './api/validation';

// Create dump with validation
app.post(
  '/api/dump',
  requireAuth,
  validate(CreateDumpSchema), // ✅ Validate body
  async (req, res) => {
    // req.body is now typed and validated
    const { content, energyLevel } = req.body as CreateDumpInput;

    // No need to check if content exists - Zod already validated
    const result = await processDump({ userId: req.user.id, content, energyLevel });

    res.json(result);
  }
);

// Get dumps with query validation
app.get(
  '/api/dumps',
  requireAuth,
  validate(GetDumpsQuerySchema, 'query'), // ✅ Validate query params
  async (req, res) => {
    const { limit, offset, completed } = req.query as GetDumpsQuery;

    // limit and offset are already converted to numbers by Zod
    const dumps = await db.query.dumps.findMany({
      where: (d) =>
        and(
          eq(d.userId, req.user.id),
          completed !== undefined ? eq(d.completed, completed) : undefined
        ),
      limit,
      offset,
    });

    res.json({ dumps, total: dumps.length, limit, offset });
  }
);

// Update timezone
app.post(
  '/api/user/timezone',
  requireAuth,
  validate(UpdateTimezoneSchema),
  async (req, res) => {
    const { timezone } = req.body as UpdateTimezoneInput;

    await setUserTimezone(req.user.id, timezone);

    res.json({ success: true });
  }
);

// Create checkout
app.post(
  '/api/stripe/create-checkout',
  requireAuth,
  validate(CreateCheckoutSchema),
  async (req, res) => {
    const { priceId, successUrl, cancelUrl } = req.body as CreateCheckoutInput;

    const session = await createCheckoutSession(
      req.user.id,
      priceId,
      successUrl || `${process.env.FRONTEND_URL}/success`,
      cancelUrl || `${process.env.FRONTEND_URL}/pricing`
    );

    res.json(session);
  }
);
*/

// ============================================================================
// TYPE-SAFE REQUEST HANDLER
// ============================================================================

/**
 * Type-safe request handler wrapper
 * Ensures request types match validation schemas
 */
export function createHandler<TBody = any, TQuery = any, TParams = any>(
  handler: (
    req: Request<TParams, any, TBody, TQuery>,
    res: Response
  ) => Promise<void> | void
) {
  return handler;
}

/*
// Usage:
app.post(
  '/api/dump',
  requireAuth,
  validate(CreateDumpSchema),
  createHandler<CreateDumpInput>(async (req, res) => {
    // req.body is typed as CreateDumpInput
    const { content, energyLevel } = req.body;
    // ...
  })
);
*/

// ============================================================================
// ERROR MESSAGES LOCALIZATION (Optional)
// ============================================================================

/**
 * Custom error map for localized messages
 */
export const customErrorMap: z.ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case z.ZodIssueCode.too_small:
      if (issue.type === 'string') {
        return { message: `Must be at least ${issue.minimum} characters` };
      }
      break;
    case z.ZodIssueCode.too_big:
      if (issue.type === 'string') {
        return { message: `Must be at most ${issue.maximum} characters` };
      }
      break;
    case z.ZodIssueCode.invalid_enum_value:
      return { message: `Invalid value. Expected: ${issue.options.join(', ')}` };
  }
  return { message: ctx.defaultError };
};

// Apply globally
z.setErrorMap(customErrorMap);
