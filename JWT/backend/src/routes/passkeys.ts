import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { eq, and } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { db } from '../db/index.js';
import { users, passkeys, refreshTokens } from '../db/schema.js';
import { signAccessToken } from '../utils/jwt.js';
import { generateRefreshToken, hashRefreshToken } from '../utils/refresh-token.js';
import { recordActivity } from '../utils/telemetry.js';
import { REFRESH_TOKEN_COOKIE_NAME, REFRESH_TOKEN_EXPIRY_DAYS } from './auth.js';

// In-memory challenge store for active WebAuthn challenges
const activeChallenges = new Map<string, string>();

export async function passkeyRoutes(fastify: FastifyInstance) {
  const RP_NAME = 'DeployCore Auth';

  const getRpId = (request: FastifyRequest) => {
    const host = request.headers.host || 'localhost:3000';
    return host.split(':')[0];
  };

  /**
   * 1. GET /auth/passkeys (Protected)
   * List registered passkeys for logged-in user.
   */
  fastify.get(
    '/auth/passkeys',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const userPasskeys = await db
        .select({
          id: passkeys.id,
          credentialId: passkeys.credentialId,
          deviceName: passkeys.deviceName,
          createdAt: passkeys.createdAt,
        })
        .from(passkeys)
        .where(eq(passkeys.userId, userId));

      return reply.send({ passkeys: userPasskeys });
    }
  );

  /**
   * 2. POST /auth/passkeys/register-options (Protected)
   * Generate WebAuthn registration options for Touch ID / Face ID / Windows Hello.
   */
  fastify.post(
    '/auth/passkeys/register-options',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const [user] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) return reply.status(404).send({ error: 'User not found' });

      // Existing passkeys to exclude re-registration
      const existingPasskeys = await db
        .select({ credentialId: passkeys.credentialId, transports: passkeys.transports })
        .from(passkeys)
        .where(eq(passkeys.userId, userId));

      const rpID = getRpId(request);

      const options = await generateRegistrationOptions({
        rpName: RP_NAME,
        rpID,
        userID: Buffer.from(userId),
        userName: user.email,
        userDisplayName: user.email.split('@')[0],
        attestationType: 'none',
        excludeCredentials: existingPasskeys.map((p) => ({
          id: p.credentialId,
          transports: p.transports ? JSON.parse(p.transports) : undefined,
        })),
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
        },
      });

      // Cache challenge with userId key
      activeChallenges.set(userId, options.challenge);

      return reply.send(options);
    }
  );

  /**
   * 3. POST /auth/passkeys/register-verify (Protected)
   * Verify WebAuthn attestation response and save credential in PostgreSQL.
   */
  fastify.post(
    '/auth/passkeys/register-verify',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const expectedChallenge = activeChallenges.get(userId);
      if (!expectedChallenge) {
        return reply.status(400).send({ error: 'Bad Request', message: 'Registration challenge expired. Please retry.' });
      }

      const body = request.body as any;
      const rpID = getRpId(request);
      const origin = request.headers.origin || `http://${request.headers.host}`;

      try {
        const verification = await verifyRegistrationResponse({
          response: body,
          expectedChallenge,
          expectedOrigin: origin,
          expectedRPID: rpID,
        });

        const { verified, registrationInfo } = verification;

        if (verified && registrationInfo) {
          const { credential } = registrationInfo;

          const credentialId = credential.id;
          const publicKey = Buffer.from(credential.publicKey).toString('base64url');
          const counter = credential.counter;
          const transports = credential.transports ? JSON.stringify(credential.transports) : null;
          const deviceName = request.headers['user-agent']?.includes('Macintosh')
            ? 'Mac Touch ID / Passkey'
            : request.headers['user-agent']?.includes('Windows')
            ? 'Windows Hello / Passkey'
            : 'FIDO2 Hardware Key';

          // Save Passkey to PostgreSQL
          await db.insert(passkeys).values({
            userId,
            credentialId,
            publicKey,
            counter,
            transports,
            deviceName,
          });

          // Clear challenge
          activeChallenges.delete(userId);

          const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
          await recordActivity('Passkey Registered Successfully', user?.email || 'user', request.ip, 'success', userId);

          return reply.send({ verified: true, message: 'Passkey registered successfully in PostgreSQL' });
        } else {
          return reply.status(400).send({ error: 'Verification Failed', message: 'Passkey verification failed.' });
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Passkey verification error';
        return reply.status(400).send({ error: 'Verification Failed', message: msg });
      }
    }
  );

  /**
   * 4. POST /auth/passkeys/authenticate-options (Public)
   * Generate WebAuthn options for passwordless login.
   */
  fastify.post('/auth/passkeys/authenticate-options', async (request: FastifyRequest, reply: FastifyReply) => {
    const rpID = getRpId(request);

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'preferred',
    });

    // Store challenge globally in Map (keyed by challenge string)
    activeChallenges.set(options.challenge, options.challenge);

    return reply.send(options);
  });

  /**
   * 5. POST /auth/passkeys/authenticate-verify (Public)
   * Verify WebAuthn assertion signature and complete passwordless sign-in.
   */
  fastify.post('/auth/passkeys/authenticate-verify', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as any;
    const credentialId = body?.id;

    if (!credentialId) {
      return reply.status(400).send({ error: 'Bad Request', message: 'Credential ID required' });
    }

    // Find passkey record in PostgreSQL
    const [storedPasskey] = await db
      .select()
      .from(passkeys)
      .where(eq(passkeys.credentialId, credentialId))
      .limit(1);

    if (!storedPasskey) {
      return reply.status(404).send({ error: 'Not Found', message: 'Passkey credential not recognized' });
    }

    const clientDataJSON = body?.response?.clientDataJSON
      ? JSON.parse(Buffer.from(body.response.clientDataJSON, 'base64').toString('utf-8'))
      : null;

    const expectedChallenge = clientDataJSON?.challenge ? activeChallenges.get(clientDataJSON.challenge) || clientDataJSON.challenge : '';
    const rpID = getRpId(request);
    const origin = request.headers.origin || `http://${request.headers.host}`;

    try {
      const verification = await verifyAuthenticationResponse({
        response: body,
        expectedChallenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: storedPasskey.credentialId,
          publicKey: Buffer.from(storedPasskey.publicKey, 'base64url'),
          counter: storedPasskey.counter,
          transports: storedPasskey.transports ? JSON.parse(storedPasskey.transports) : undefined,
        },
      });

      const { verified, authenticationInfo } = verification;

      if (verified && authenticationInfo) {
        // Update counter in PostgreSQL
        await db
          .update(passkeys)
          .set({ counter: authenticationInfo.newCounter })
          .where(eq(passkeys.id, storedPasskey.id));

        // Fetch user details for token signing
        const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, storedPasskey.userId)).limit(1);

        // Sign RS256 access token
        const accessToken = await signAccessToken(storedPasskey.userId);

        // Issue rotated refresh token
        const rawRefreshToken = generateRefreshToken();
        const tokenHash = hashRefreshToken(rawRefreshToken);
        const familyId = randomUUID();
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

        await db.insert(refreshTokens).values({
          userId: storedPasskey.userId,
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

        await recordActivity('Passwordless Passkey Sign-In Success', user?.email || 'user', request.ip, 'success', storedPasskey.userId);

        return reply.send({
          accessToken,
          tokenType: 'Bearer',
          expiresIn: 600,
        });
      } else {
        return reply.status(400).send({ error: 'Authentication Failed', message: 'Passkey assertion check failed' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Passkey authentication error';
      return reply.status(400).send({ error: 'Authentication Failed', message: msg });
    }
  });

  /**
   * 6. DELETE /auth/passkeys/:id (Protected)
   * Delete/revoke a passkey from PostgreSQL.
   */
  fastify.delete(
    '/auth/passkeys/:id',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { id } = (request.params || {}) as { id: string };

      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      await db
        .delete(passkeys)
        .where(and(eq(passkeys.id, id), eq(passkeys.userId, userId)));

      const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
      await recordActivity('Passkey Revoked', user?.email || 'user', request.ip, 'warning', userId);

      return reply.send({ message: 'Passkey credential revoked from PostgreSQL' });
    }
  );
}
