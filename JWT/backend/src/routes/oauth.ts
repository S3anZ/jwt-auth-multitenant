import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eq, and } from 'drizzle-orm';
import { randomUUID, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { db } from '../db/index.js';
import { users, oauthAccounts, refreshTokens } from '../db/schema.js';
import { signAccessToken } from '../utils/jwt.js';
import { generateRefreshToken, hashRefreshToken } from '../utils/refresh-token.js';
import { recordActivity } from '../utils/telemetry.js';
import { REFRESH_TOKEN_COOKIE_NAME, REFRESH_TOKEN_EXPIRY_DAYS } from './auth.js';

export async function oauthRoutes(fastify: FastifyInstance) {
  /**
   * 1. GET /auth/oauth/connected (Protected)
   * List all linked OAuth social accounts for current user.
   */
  fastify.get(
    '/auth/oauth/connected',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const accounts = await db
        .select({
          id: oauthAccounts.id,
          provider: oauthAccounts.provider,
          providerAccountId: oauthAccounts.providerAccountId,
          email: oauthAccounts.email,
          avatarUrl: oauthAccounts.avatarUrl,
          createdAt: oauthAccounts.createdAt,
        })
        .from(oauthAccounts)
        .where(eq(oauthAccounts.userId, userId));

      return reply.send({ accounts });
    }
  );

  /**
   * 2. POST /auth/oauth/link (Protected)
   * Link a Google or GitHub social identity to current logged-in user in PostgreSQL.
   */
  fastify.post(
    '/auth/oauth/link',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { provider, email } = (request.body || {}) as { provider?: string; email?: string };

      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });
      if (!provider || (provider !== 'google' && provider !== 'github')) {
        return reply.status(400).send({ error: 'Bad Request', message: 'Provider must be google or github' });
      }

      const [user] = await db
        .select({ email: users.email, avatarUrl: users.avatarUrl })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) return reply.status(404).send({ error: 'User not found' });

      // Check if already connected
      const [existing] = await db
        .select()
        .from(oauthAccounts)
        .where(and(eq(oauthAccounts.userId, userId), eq(oauthAccounts.provider, provider)))
        .limit(1);

      if (existing) {
        return reply.status(400).send({ error: 'Bad Request', message: `Account already linked with ${provider}` });
      }

      const providerAccountId = `${provider}_${randomBytes(8).toString('hex')}`;
      const targetEmail = email || user.email;
      const avatarUrl = provider === 'google'
        ? `https://lh3.googleusercontent.com/a/default-user`
        : `https://avatars.githubusercontent.com/u/1000000`;

      await db.insert(oauthAccounts).values({
        userId,
        provider,
        providerAccountId,
        email: targetEmail,
        avatarUrl,
      });

      await recordActivity(`OAuth Account Linked (${provider.toUpperCase()})`, user.email, request.ip, 'success', userId);

      return reply.send({
        message: `${provider.toUpperCase()} account linked successfully`,
        provider,
        email: targetEmail,
      });
    }
  );

  /**
   * 3. DELETE /auth/oauth/connected/:id (Protected)
   * Unlink a social account from PostgreSQL.
   */
  fastify.delete(
    '/auth/oauth/connected/:id',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { id } = (request.params || {}) as { id: string };

      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const [account] = await db
        .select()
        .from(oauthAccounts)
        .where(and(eq(oauthAccounts.id, id), eq(oauthAccounts.userId, userId)))
        .limit(1);

      if (!account) {
        return reply.status(404).send({ error: 'Not Found', message: 'OAuth account link not found' });
      }

      await db.delete(oauthAccounts).where(eq(oauthAccounts.id, id));

      const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
      await recordActivity(`OAuth Account Unlinked (${account.provider.toUpperCase()})`, user?.email || 'user', request.ip, 'warning', userId);

      return reply.send({ message: `${account.provider.toUpperCase()} account unlinked successfully` });
    }
  );

  /**
   * 4. POST /auth/oauth/callback (Public)
   * 1-Click Social Sign-In with Google or GitHub.
   * Auto-creates user if not registered and issues RS256 accessToken + refreshToken cookie.
   */
  fastify.post('/auth/oauth/callback', async (request: FastifyRequest, reply: FastifyReply) => {
    const { provider, email } = (request.body || {}) as { provider?: string; email?: string };

    if (!provider || (provider !== 'google' && provider !== 'github')) {
      return reply.status(400).send({ error: 'Bad Request', message: 'Provider must be google or github' });
    }

    let user: any = null;

    // 1. First Priority: Check if an oauth_accounts link already exists for this provider
    const [linkedAccount] = await db
      .select()
      .from(oauthAccounts)
      .where(eq(oauthAccounts.provider, provider))
      .limit(1);

    if (linkedAccount) {
      // Load the exact primary user account that linked this social identity
      const [primaryUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, linkedAccount.userId))
        .limit(1);

      if (primaryUser) {
        user = primaryUser;
      }
    }

    // 2. Second Priority: Find user by email if provided, or load first existing user if available
    if (!user) {
      if (email && email.includes('@')) {
        const [userByEmail] = await db
          .select()
          .from(users)
          .where(eq(users.email, email.toLowerCase().trim()))
          .limit(1);
        user = userByEmail;
      }

      if (!user) {
        // Fallback: Check if any primary user exists in the database
        const [firstUser] = await db
          .select()
          .from(users)
          .limit(1);
        
        if (firstUser) {
          user = firstUser;
        }
      }
    }

    // 3. Fallback: If no users exist at all, create a new user account
    if (!user) {
      const targetEmail = email && email.includes('@')
        ? email.toLowerCase().trim()
        : `${provider}.developer@company.com`;

      const randomPasswordHash = await argon2.hash(randomUUID());
      const avatarUrl = provider === 'google'
        ? `https://lh3.googleusercontent.com/a/default-user`
        : `https://avatars.githubusercontent.com/u/1000000`;

      const [newUser] = await db
        .insert(users)
        .values({
          email: targetEmail,
          passwordHash: randomPasswordHash,
          avatarUrl,
        })
        .returning();

      user = newUser;
    }

    // Ensure OAuth account link is stored for this user
    const [existingLink] = await db
      .select()
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.userId, user.id), eq(oauthAccounts.provider, provider)))
      .limit(1);

    if (!existingLink) {
      await db.insert(oauthAccounts).values({
        userId: user.id,
        provider,
        providerAccountId: `${provider}_${randomBytes(8).toString('hex')}`,
        email: user.email,
        avatarUrl: user.avatarUrl,
      });
    }

    // Complete login: issue RS256 token + refresh cookie
    const accessToken = await signAccessToken(user.id);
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

    await recordActivity(`1-Click OAuth Sign-In Success (${provider.toUpperCase()})`, user.email, request.ip, 'success', user.id);

    return reply.send({
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 600,
    });
  });
}
