import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { recordActivity } from '../utils/telemetry.js';

// Helper to generate 10 backup codes (e.g. "A1B2-C3D4")
function generateBackupCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < 10; i++) {
    const raw = randomBytes(4).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export async function twoFactorRoutes(fastify: FastifyInstance) {
  /**
   * 1. GET /auth/2fa/status (Protected)
   * Check 2FA enablement status for current user.
   */
  fastify.get(
    '/auth/2fa/status',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const [user] = await db
        .select({ totpEnabled: users.totpEnabled })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      return reply.send({ totpEnabled: user?.totpEnabled || false });
    }
  );

  /**
   * 2. POST /auth/2fa/setup (Protected)
   * Generates Base32 TOTP secret, QR code image, and 10 emergency backup codes.
   */
  fastify.post(
    '/auth/2fa/setup',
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

      // Generate secret & TOTP instance
      const secret = new OTPAuth.Secret({ size: 20 });
      const totp = new OTPAuth.TOTP({
        issuer: 'DeployCore',
        label: user.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: secret,
      });

      const uri = totp.toString();
      const qrCodeUrl = await QRCode.toDataURL(uri);
      const backupCodes = generateBackupCodes();

      // Store unconfirmed secret and backup codes in DB
      await db
        .update(users)
        .set({
          totpSecret: secret.base32,
          backupCodes: JSON.stringify(backupCodes),
        })
        .where(eq(users.id, userId));

      return reply.send({
        secret: secret.base32,
        qrCodeUrl,
        backupCodes,
      });
    }
  );

  /**
   * 3. POST /auth/2fa/enable (Protected)
   * Verifies initial 6-digit TOTP code and activates 2FA in PostgreSQL.
   */
  fastify.post(
    '/auth/2fa/enable',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { code } = (request.body || {}) as { code?: string };

      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });
      if (!code) return reply.status(400).send({ error: 'Bad Request', message: '6-digit code required' });

      const [user] = await db
        .select({ email: users.email, totpSecret: users.totpSecret })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user?.totpSecret) {
        return reply.status(400).send({ error: 'Bad Request', message: '2FA setup not initiated. Run /auth/2fa/setup first.' });
      }

      const cleanCode = code.replace(/\s+/g, '').trim();

      const totp = new OTPAuth.TOTP({
        issuer: 'DeployCore',
        label: user.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(user.totpSecret),
      });

      // Allow window: 2 (60-second time drift tolerance for mobile clocks)
      const delta = totp.validate({ token: cleanCode, window: 2 });

      if (delta === null) {
        return reply.status(400).send({
          error: 'Invalid Code',
          message: 'Invalid 6-digit 2FA code. Please ensure your device clock is in sync and try again.',
        });
      }

      // Activate 2FA in DB
      await db
        .update(users)
        .set({ totpEnabled: true })
        .where(eq(users.id, userId));

      await recordActivity('2FA Enabled Successfully', user.email, request.ip, 'success', userId);

      return reply.send({
        message: 'Two-Factor Authentication (2FA) enabled successfully',
        totpEnabled: true,
      });
    }
  );

  /**
   * 4. POST /auth/2fa/disable (Protected)
   * Disables 2FA and clears secrets in PostgreSQL.
   */
  fastify.post(
    '/auth/2fa/disable',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });

      const [user] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      await db
        .update(users)
        .set({
          totpEnabled: false,
          totpSecret: null,
          backupCodes: null,
        })
        .where(eq(users.id, userId));

      await recordActivity('2FA Disabled', user?.email || 'user', request.ip, 'warning', userId);

      return reply.send({
        message: 'Two-Factor Authentication (2FA) disabled',
        totpEnabled: false,
      });
    }
  );

  /**
   * 5. POST /auth/2fa/verify (Protected)
   * Verifies 6-digit TOTP code or consumes a single-use backup code.
   */
  fastify.post(
    '/auth/2fa/verify',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { code } = (request.body || {}) as { code?: string };

      if (!userId) return reply.status(401).send({ error: 'Unauthorized' });
      if (!code) return reply.status(400).send({ error: 'Bad Request', message: 'Verification code required' });

      const [user] = await db
        .select({
          email: users.email,
          totpSecret: users.totpSecret,
          totpEnabled: users.totpEnabled,
          backupCodes: users.backupCodes,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user?.totpEnabled || !user.totpSecret) {
        return reply.status(400).send({ error: 'Bad Request', message: '2FA is not enabled on this account' });
      }

      const cleanCode = code.replace(/\s+/g, '').trim().toUpperCase();

      // Check standard 6-digit TOTP
      const totp = new OTPAuth.TOTP({
        issuer: 'DeployCore',
        label: user.email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(user.totpSecret),
      });

      const delta = totp.validate({ token: cleanCode, window: 2 });

      if (delta !== null) {
        await recordActivity('2FA TOTP Verified', user.email, request.ip, 'success', userId);
        return reply.send({ valid: true, method: 'totp' });
      }

      // Check emergency backup code
      const backupCodesList: string[] = user.backupCodes ? JSON.parse(user.backupCodes) : [];

      if (backupCodesList.includes(cleanCode)) {
        // Consume backup code (remove it from list)
        const updatedBackupCodes = backupCodesList.filter((c) => c !== cleanCode);
        await db
          .update(users)
          .set({ backupCodes: JSON.stringify(updatedBackupCodes) })
          .where(eq(users.id, userId));

        await recordActivity('2FA Backup Code Consumed', user.email, request.ip, 'warning', userId);
        return reply.send({ valid: true, method: 'backup_code', remainingBackupCodes: updatedBackupCodes.length });
      }

      await recordActivity('2FA Verification Failed', user.email, request.ip, 'danger', userId);
      return reply.status(400).send({ error: 'Invalid Code', message: 'Invalid 2FA code or backup code.' });
    }
  );
}
