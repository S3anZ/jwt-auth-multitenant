import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { eq, and, isNull, gt, desc } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users, refreshTokens } from '../db/schema.js';
import { signAccessToken, verifyAccessToken, signPreAuthToken } from '../utils/jwt.js';
import { generateRefreshToken, hashRefreshToken } from '../utils/refresh-token.js';
import { recordActivity, incrementRequestCount } from '../utils/telemetry.js';
import { rateLimiter } from '../services/rateLimiter.js';
import { env } from '../config/env.js';

// Dynamic refresh token expiry from env
export const REFRESH_TOKEN_EXPIRY_DAYS = env.REFRESH_TOKEN_EXPIRY_DAYS;
export const REFRESH_TOKEN_COOKIE_NAME = 'refreshToken';

export async function authRoutes(fastify: FastifyInstance) {
  // Track incoming requests for telemetry
  fastify.addHook('onRequest', async (req) => {
    incrementRequestCount();
  });

  /**
   * 1. POST /auth/register
   * Validates input, hashes password using Argon2id, creates user in DB.
   * Single-purpose route (no auto-login).
   */
  fastify.post(
    '/auth/register',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email' },
            password: { type: 'string', minLength: 8 },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: { email: string; password: string } }>, reply: FastifyReply) => {
      const { email, password } = request.body;

      // Check if user already exists
      const [existingUser] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).limit(1);
      if (existingUser) {
        recordActivity('Failed Registration (Email Taken)', email, request.ip, 'warning');
        return reply.status(409).send({ error: 'Conflict', message: 'User with this email already exists' });
      }

      // Hash password using Argon2 (Argon2id default)
      const passwordHash = await argon2.hash(password);

      // Create new user with no assigned workspace ('None')
      const [newUser] = await db
        .insert(users)
        .values({
          email: email.toLowerCase().trim(),
          passwordHash,
          organization: 'None',
          role: 'Viewer',
        })
        .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

      recordActivity('Account Registered', newUser.email, request.ip, 'success');

      return reply.status(201).send({
        message: 'User registered successfully',
        user: {
          id: newUser.id,
          email: newUser.email,
          createdAt: newUser.createdAt,
        },
      });
    }
  );

  /**
   * 2. POST /auth/login
   * Verifies credentials, issues access token (body) + refresh token (httpOnly cookie).
   */
  fastify.post(
    '/auth/login',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string' },
            password: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: { email: string; password: string } }>, reply: FastifyReply) => {
      const { email, password } = request.body;

      // 🛡️ Brute Force & Rate Limit Lockout Check
      const lockoutCheck = rateLimiter.isLockedOut(request.ip, email);
      if (lockoutCheck.locked) {
        return reply.status(429).send({
          error: 'Too Many Requests',
          message: `Account/IP temporarily locked out due to multiple failed login attempts. Retry in ${lockoutCheck.remainingSeconds} seconds.`,
          remainingSeconds: lockoutCheck.remainingSeconds,
        });
      }

      // Find user by email
      const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).limit(1);
      if (!user) {
        await rateLimiter.recordFailedAttempt(request.ip, email, request.headers['user-agent']);
        recordActivity('Failed Login Attempt', email, request.ip, 'danger');
        return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid email or password' });
      }

      // Verify password with Argon2
      const isValidPassword = await argon2.verify(user.passwordHash, password);
      if (!isValidPassword) {
        await rateLimiter.recordFailedAttempt(request.ip, email, request.headers['user-agent']);
        recordActivity('Failed Login (Wrong Password)', email, request.ip, 'danger');
        return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid email or password' });
      }

      // Reset failed attempt counter on successful credential check
      rateLimiter.recordSuccess(request.ip, email);

      // Check if user has 2FA enabled
      if (user.totpEnabled && user.totpSecret) {
        const preAuthToken = await signPreAuthToken(user.id);
        recordActivity('2FA Security Challenge Issued', user.email, request.ip, 'warning', user.id);

        return reply.send({
          requires2FA: true,
          preAuthToken,
          message: 'Two-factor authentication required',
        });
      }

      // Sign RS256 access token with role and email claims
      const accessToken = await signAccessToken(user.id, user.role || 'Owner', user.email);

      // Generate opaque refresh token & SHA-256 hash for database with a new familyId
      const rawRefreshToken = generateRefreshToken();
      const tokenHash = hashRefreshToken(rawRefreshToken);
      const familyId = randomUUID();

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

      // Save refresh token hash in DB
      await db.insert(refreshTokens).values({
        userId: user.id,
        familyId,
        tokenHash,
        userAgent: request.headers['user-agent'] || 'Unknown Browser',
        ipAddress: request.ip || '127.0.0.1',
        expiresAt,
      });

      // Set httpOnly cookie with raw refresh token
      reply.setCookie(REFRESH_TOKEN_COOKIE_NAME, rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        path: '/auth',
        expires: expiresAt,
      });

      recordActivity('User Login Success', user.email, request.ip, 'success', user.id);

      return reply.send({
        accessToken,
        tokenType: 'Bearer',
        expiresIn: 600, // 10 minutes in seconds
      });
    }
  );

  /**
   * 2b. POST /auth/login/2fa
   * Verifies 2FA challenge code during login and completes authentication.
   */
  fastify.post(
    '/auth/login/2fa',
    async (request: FastifyRequest<{ Body: { preAuthToken: string; code: string } }>, reply: FastifyReply) => {
      const { preAuthToken, code } = request.body || {};

      if (!preAuthToken || !code) {
        return reply.status(400).send({ error: 'Bad Request', message: 'preAuthToken and 2FA code are required' });
      }

      let userId: string;
      try {
        const payload = await verifyAccessToken(preAuthToken);
        userId = payload.sub;
      } catch {
        return reply.status(401).send({ error: 'Unauthorized', message: '2FA session expired. Please log in again.' });
      }

      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user || !user.totpSecret || !user.totpEnabled) {
        return reply.status(400).send({ error: 'Bad Request', message: '2FA not enabled for user' });
      }

      const cleanCode = code.replace(/\s+/g, '').trim().toUpperCase();

      // Check TOTP
      const OTPAuth = await import('otpauth');
      const totp = new OTPAuth.TOTP({
        issuer: 'DeployCore',
        label: user.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(user.totpSecret),
      });

      let isValid = totp.validate({ token: cleanCode, window: 2 }) !== null;

      // Check Backup Code if TOTP fails
      if (!isValid && user.backupCodes) {
        const backupList: string[] = JSON.parse(user.backupCodes);
        if (backupList.includes(cleanCode)) {
          isValid = true;
          // Consume backup code
          const updatedList = backupList.filter((c) => c !== cleanCode);
          await db.update(users).set({ backupCodes: JSON.stringify(updatedList) }).where(eq(users.id, userId));
        }
      }

      if (!isValid) {
        recordActivity('2FA Login Challenge Failed', user.email, request.ip, 'danger', user.id);
        return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid 2FA code or emergency backup code' });
      }

      // 2FA Verified! Complete login
      const accessToken = await signAccessToken(user.id, user.role || 'Owner', user.email);

      const rawRefreshToken = generateRefreshToken();
      const tokenHash = hashRefreshToken(rawRefreshToken);
      const familyId = randomUUID();

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

      await db.insert(refreshTokens).values({
        userId: user.id,
        familyId,
        tokenHash,
        userAgent: request.headers['user-agent'] || 'Unknown Browser',
        ipAddress: request.ip || '127.0.0.1',
        expiresAt,
      });

      reply.setCookie(REFRESH_TOKEN_COOKIE_NAME, rawRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        path: '/auth',
        expires: expiresAt,
      });

      recordActivity('User Login Success (2FA Verified)', user.email, request.ip, 'success', user.id);

      return reply.send({
        accessToken,
        tokenType: 'Bearer',
        expiresIn: 600,
      });
    }
  );

  /**
   * 3. POST /auth/refresh
   * Implements Refresh Token Rotation & Reuse Attack Mitigation.
   * On every call:
   * - Verifies current token.
   * - If a previously revoked token is presented (reuse attack), revokes ALL sessions in that family.
   * - Otherwise, revokes current token and issues a new refresh token + access token pair.
   */
  fastify.post('/auth/refresh', async (request: FastifyRequest, reply: FastifyReply) => {
    const rawRefreshToken = request.cookies[REFRESH_TOKEN_COOKIE_NAME];

    if (!rawRefreshToken) {
      return reply.status(401).send({ error: 'Unauthorized', message: 'Refresh token cookie missing' });
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const now = new Date();

    // Query token record by hash (including revoked ones to check for reuse attacks)
    const [tokenRecord] = await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!tokenRecord) {
      reply.clearCookie(REFRESH_TOKEN_COOKIE_NAME, { path: '/auth' });
      return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid refresh token' });
    }

    // --- REUSE ATTACK DETECTION ---
    // If an ALREADY REVOKED token is presented, an attacker is attempting a replay attack!
    if (tokenRecord.revokedAt) {
      // Instantly revoke ALL active refresh tokens sharing this familyId!
      await db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(eq(refreshTokens.familyId, tokenRecord.familyId));

      await recordActivity(
        'Refresh Token Reuse Attack Detected - Revoked All Family Sessions',
        tokenRecord.userId,
        request.ip,
        'danger',
        tokenRecord.userId
      );

      reply.clearCookie(REFRESH_TOKEN_COOKIE_NAME, { path: '/auth' });
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Security Alert: Refresh token reuse detected. All sessions in family revoked.',
      });
    }

    // Check token expiration
    if (tokenRecord.expiresAt <= now) {
      reply.clearCookie(REFRESH_TOKEN_COOKIE_NAME, { path: '/auth' });
      return reply.status(401).send({ error: 'Unauthorized', message: 'Refresh token expired' });
    }

    // --- REFRESH TOKEN ROTATION ---
    // 1. Revoke the used refresh token
    await db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(eq(refreshTokens.id, tokenRecord.id));

    // 2. Issue a brand new refresh token linked to the SAME familyId
    const newRawRefreshToken = generateRefreshToken();
    const newTokenHash = hashRefreshToken(newRawRefreshToken);
    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

    await db.insert(refreshTokens).values({
      userId: tokenRecord.userId,
      familyId: tokenRecord.familyId,
      tokenHash: newTokenHash,
      userAgent: request.headers['user-agent'] || 'Unknown Browser',
      ipAddress: request.ip || '127.0.0.1',
      expiresAt: newExpiresAt,
    });

    // 3. Query user for role & issue new RS256 access token
    const [userRecord] = await db.select().from(users).where(eq(users.id, tokenRecord.userId)).limit(1);
    const userRole = userRecord?.role || 'Owner';
    const userEmail = userRecord?.email || '';
    const newAccessToken = await signAccessToken(tokenRecord.userId, userRole, userEmail);

    // 4. Update httpOnly cookie with new rotated refresh token
    reply.setCookie(REFRESH_TOKEN_COOKIE_NAME, newRawRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      path: '/auth',
      expires: newExpiresAt,
    });

    await recordActivity('Refresh Token Rotated', tokenRecord.userId, request.ip, 'success', tokenRecord.userId);

    return reply.send({
      accessToken: newAccessToken,
      tokenType: 'Bearer',
      expiresIn: 600,
    });
  });

  /**
   * 4. POST /auth/logout
   * Revokes refresh token in DB and clears cookie.
   */
  fastify.post('/auth/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    const rawRefreshToken = request.cookies[REFRESH_TOKEN_COOKIE_NAME];

    if (rawRefreshToken) {
      const tokenHash = hashRefreshToken(rawRefreshToken);

      // Revoke refresh token in database if found
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.tokenHash, tokenHash));
    }

    // Clear refresh token cookie
    reply.clearCookie(REFRESH_TOKEN_COOKIE_NAME, {
      path: '/auth',
    });

    return reply.send({ message: 'Logged out successfully' });
  });

  /**
   * 5. GET /auth/sessions
   * Returns list of active non-revoked refresh token sessions for the logged in user.
   */
  fastify.get(
    '/auth/sessions',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const rawCurrentToken = request.cookies[REFRESH_TOKEN_COOKIE_NAME];
      const currentTokenHash = rawCurrentToken ? hashRefreshToken(rawCurrentToken) : null;
      const now = new Date();

      const activeTokens = await db
        .select()
        .from(refreshTokens)
        .where(
          and(
            eq(refreshTokens.userId, userId),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, now)
          )
        )
        .orderBy(desc(refreshTokens.issuedAt));

      let matchedCurrent = false;

      const sessions = activeTokens.map((t) => {
        let isCurrent = false;
        if (currentTokenHash && t.tokenHash === currentTokenHash) {
          isCurrent = true;
          matchedCurrent = true;
        }

        const ip = t.ipAddress || request.ip || '127.0.0.1';
        const isLocal = ip === '127.0.0.1' || ip === '::1' || ip.includes('localhost');

        return {
          id: t.id,
          device: t.userAgent?.includes('Mobile') ? 'Mobile Device' : 'Desktop Workstation',
          browser: t.userAgent || 'Web Browser',
          ip,
          location: isLocal ? 'Localhost / Dev Environment' : `Network Node (${ip})`,
          issuedAt: t.issuedAt,
          expiresAt: t.expiresAt,
          current: isCurrent,
        };
      });

      // Multi-network fallback: If cookie hash wasn't sent or didn't match (e.g. cross-network / Bearer auth), mark most recent active session as current
      if (!matchedCurrent && sessions.length > 0) {
        sessions[0].current = true;
      }

      return reply.send({ sessions });
    }
  );

  /**
   * 6. POST /auth/sessions/:id/revoke
   * Revokes a specific active session by ID.
   */
  fastify.post(
    '/auth/sessions/:id/revoke',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { id } = request.params as { id: string };
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, id), eq(refreshTokens.userId, userId)));

      recordActivity('Revoked Session Token', userId, request.ip, 'warning');

      return reply.send({ message: 'Session revoked successfully', sessionId: id });
    }
  );
}
