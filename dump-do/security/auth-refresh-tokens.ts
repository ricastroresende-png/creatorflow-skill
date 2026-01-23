// Refresh Token Authentication - Dump.do
// ✅ Fixes PWA/offline session expiration issues

import jwt from 'jsonwebtoken';
import { db } from '../database/client';
import { users, refreshTokens } from '../database/schema';
import { eq, and, gt } from 'drizzle-orm';
import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { logger } from './observability';

// ============================================================================
// REFRESH TOKEN SCHEMA (add to database/schema.ts)
// ============================================================================

/*
export const refreshTokens = pgTable('refresh_tokens', {
  id: serial('id').primaryKey(),
  userId: varchar('user_id', { length: 255 }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  token: varchar('token', { length: 255 }).notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastUsedAt: timestamp('last_used_at'),
  deviceInfo: varchar('device_info', { length: 500 }), // User agent
  ipAddress: varchar('ip_address', { length: 45 }),
}, (table) => ({
  userIdIdx: index('refresh_tokens_user_id_idx').on(table.userId),
  tokenIdx: uniqueIndex('refresh_tokens_token_idx').on(table.token),
  expiresAtIdx: index('refresh_tokens_expires_at_idx').on(table.expiresAt),
}));
*/

// ============================================================================
// TOKEN CONFIGURATION
// ============================================================================

const ACCESS_TOKEN_SECRET = process.env.JWT_ACCESS_SECRET || 'change-me-in-production';
const REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_SECRET || 'change-me-in-production-2';

const ACCESS_TOKEN_EXPIRY = '15m'; // Short-lived
const REFRESH_TOKEN_EXPIRY = 30 * 24 * 60 * 60 * 1000; // 30 days in ms

interface TokenPayload {
  userId: string;
  email: string;
}

// ============================================================================
// TOKEN GENERATION
// ============================================================================

/**
 * Generate access token (short-lived, 15 minutes)
 */
export function generateAccessToken(user: { id: string; email: string }): string {
  return jwt.sign(
    { userId: user.id, email: user.email },
    ACCESS_TOKEN_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY }
  );
}

/**
 * Generate refresh token (long-lived, 30 days)
 * Stored in database for revocation capability
 */
export async function generateRefreshToken(
  userId: string,
  req: Request
): Promise<string> {
  // Generate cryptographically secure token
  const token = crypto.randomBytes(64).toString('hex');

  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY);

  // Store in database
  await db.insert(refreshTokens).values({
    userId,
    token,
    expiresAt,
    deviceInfo: req.headers['user-agent'] || 'unknown',
    ipAddress: req.ip || 'unknown',
  });

  logger.info('Refresh token generated', {
    userId,
    expiresAt: expiresAt.toISOString(),
  });

  return token;
}

// ============================================================================
// TOKEN VERIFICATION
// ============================================================================

/**
 * Verify access token
 */
export function verifyAccessToken(token: string): TokenPayload {
  try {
    const payload = jwt.verify(token, ACCESS_TOKEN_SECRET) as TokenPayload;
    return payload;
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('ACCESS_TOKEN_EXPIRED');
    }
    throw new Error('INVALID_ACCESS_TOKEN');
  }
}

/**
 * Verify refresh token (checks database)
 */
export async function verifyRefreshToken(token: string): Promise<string> {
  const tokenRecord = await db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.token, token),
        gt(refreshTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!tokenRecord[0]) {
    throw new Error('INVALID_REFRESH_TOKEN');
  }

  // Update last used timestamp
  await db
    .update(refreshTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(refreshTokens.id, tokenRecord[0].id));

  return tokenRecord[0].userId;
}

// ============================================================================
// AUTHENTICATION MIDDLEWARE
// ============================================================================

/**
 * Middleware to verify access token
 * If expired, returns 401 with specific error code
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Unauthorized',
      code: 'NO_TOKEN',
    });
    return;
  }

  const token = authHeader.substring(7);

  try {
    const payload = verifyAccessToken(token);

    // Attach user to request
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);

    if (!user[0]) {
      res.status(401).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    req.user = user[0];
    next();
  } catch (error: any) {
    if (error.message === 'ACCESS_TOKEN_EXPIRED') {
      res.status(401).json({
        error: 'Access token expired',
        code: 'TOKEN_EXPIRED',
        message: 'Use refresh token to get new access token',
      });
      return;
    }

    res.status(401).json({
      error: 'Invalid token',
      code: 'INVALID_TOKEN',
    });
  }
}

// ============================================================================
// REFRESH ENDPOINT
// ============================================================================

/**
 * POST /api/auth/refresh
 * Exchange refresh token for new access token
 */
export async function handleRefreshToken(
  req: Request,
  res: Response
): Promise<void> {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    res.status(400).json({
      error: 'Refresh token required',
      code: 'NO_REFRESH_TOKEN',
    });
    return;
  }

  try {
    // Verify refresh token
    const userId = await verifyRefreshToken(refreshToken);

    // Get user
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user[0]) {
      res.status(401).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Generate new access token
    const accessToken = generateAccessToken({
      id: user[0].id,
      email: user[0].email,
    });

    logger.info('Access token refreshed', { userId: user[0].id });

    res.json({
      accessToken,
      expiresIn: 900, // 15 minutes in seconds
      user: {
        id: user[0].id,
        email: user[0].email,
        firstName: user[0].firstName,
        lastName: user[0].lastName,
        subscriptionStatus: user[0].subscriptionStatus,
      },
    });
  } catch (error: any) {
    logger.warn('Refresh token verification failed', {
      error: error.message,
    });

    res.status(401).json({
      error: 'Invalid refresh token',
      code: 'INVALID_REFRESH_TOKEN',
      message: 'Please login again',
    });
  }
}

// ============================================================================
// TOKEN REVOCATION
// ============================================================================

/**
 * Revoke refresh token (logout)
 */
export async function revokeRefreshToken(token: string): Promise<void> {
  await db.delete(refreshTokens).where(eq(refreshTokens.token, token));

  logger.info('Refresh token revoked');
}

/**
 * Revoke all refresh tokens for a user (logout all devices)
 */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  await db.delete(refreshTokens).where(eq(refreshTokens.userId, userId));

  logger.info('All refresh tokens revoked', { userId });
}

/**
 * Cleanup expired tokens (run daily)
 */
export async function cleanupExpiredTokens(): Promise<number> {
  const result = await db
    .delete(refreshTokens)
    .where(gt(new Date(), refreshTokens.expiresAt))
    .returning({ id: refreshTokens.id });

  logger.info('Expired refresh tokens cleaned up', { count: result.length });

  return result.length;
}

// ============================================================================
// CLIENT-SIDE INTEGRATION (for reference)
// ============================================================================

/*
// client/src/lib/api.ts
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

// Store tokens
let accessToken = localStorage.getItem('accessToken');
let refreshToken = localStorage.getItem('refreshToken');

// Add access token to requests
api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Handle token expiration
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If access token expired and we have refresh token
    if (
      error.response?.status === 401 &&
      error.response?.data?.code === 'TOKEN_EXPIRED' &&
      refreshToken &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      try {
        // Get new access token
        const response = await axios.post('/api/auth/refresh', {
          refreshToken,
        });

        accessToken = response.data.accessToken;
        localStorage.setItem('accessToken', accessToken);

        // Retry original request with new token
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        // Refresh failed - redirect to login
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;

// client/src/hooks/use-user.ts
import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';

export function useUser() {
  return useQuery({
    queryKey: ['user'],
    queryFn: async () => {
      const response = await api.get('/user');
      return response.data;
    },
    retry: false, // Don't retry on 401
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}
*/

// ============================================================================
// LOGIN ENDPOINT (generates both tokens)
// ============================================================================

/**
 * POST /api/auth/login (after OAuth callback)
 * Generates access + refresh tokens
 */
export async function handleLogin(
  req: Request,
  res: Response,
  user: { id: string; email: string }
): Promise<void> {
  // Generate tokens
  const accessToken = generateAccessToken(user);
  const refreshToken = await generateRefreshToken(user.id, req);

  logger.info('User logged in', { userId: user.id });

  res.json({
    accessToken,
    refreshToken,
    expiresIn: 900, // 15 minutes
    user: {
      id: user.id,
      email: user.email,
    },
  });
}

/**
 * POST /api/auth/logout
 * Revokes refresh token
 */
export async function handleLogout(req: Request, res: Response): Promise<void> {
  const { refreshToken } = req.body;

  if (refreshToken) {
    await revokeRefreshToken(refreshToken);
  }

  logger.info('User logged out', { userId: req.user?.id });

  res.json({ success: true });
}

// ============================================================================
// USAGE IN EXPRESS APP
// ============================================================================

/*
// server/routes.ts
import { requireAuth, handleRefreshToken, handleLogin, handleLogout } from './security/auth-refresh-tokens';

// Protected routes use requireAuth middleware
app.get('/api/user', requireAuth, async (req, res) => {
  res.json(req.user);
});

app.post('/api/dump', requireAuth, async (req, res) => {
  // req.user is populated by requireAuth middleware
  const userId = req.user.id;
  // ... process dump
});

// Auth endpoints
app.post('/api/auth/refresh', handleRefreshToken);
app.post('/api/auth/logout', handleLogout);

// OAuth callback (after Replit auth)
app.get('/api/auth/callback', async (req, res) => {
  // ... verify OAuth token
  const user = await createOrUpdateUser(oauthProfile);

  // Generate tokens
  await handleLogin(req, res, user);
});
*/
