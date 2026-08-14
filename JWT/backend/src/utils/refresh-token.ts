import crypto from 'node:crypto';

/**
 * Generates a cryptographically secure, opaque random refresh token string.
 * This is NOT a JWT — it is high-entropy random data (64 hex bytes).
 */
export function generateRefreshToken(): string {
  return crypto.randomBytes(64).toString('hex');
}

/**
 * Computes a SHA-256 hash of the raw refresh token for database storage.
 * Raw tokens should NEVER be stored directly in the database.
 */
export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Verifies a presented raw refresh token against a stored hash using timing-safe comparison.
 */
export function verifyRefreshToken(presentedToken: string, storedHash: string): boolean {
  const presentedHash = hashRefreshToken(presentedToken);
  
  const bufferA = Buffer.from(presentedHash, 'hex');
  const bufferB = Buffer.from(storedHash, 'hex');

  if (bufferA.length !== bufferB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufferA, bufferB);
}
