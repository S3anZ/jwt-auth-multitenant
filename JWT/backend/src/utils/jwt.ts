import * as jose from 'jose';
import { ensureRSAKeyPair } from './keys.js';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  iat?: number;
  exp?: number;
  [key: string]: unknown;
}

let privateKeyPromise: Promise<jose.KeyLike> | null = null;
let publicKeyPromise: Promise<jose.KeyLike> | null = null;

async function getPrivateKey(): Promise<jose.KeyLike> {
  if (!privateKeyPromise) {
    const { privateKeyPem } = ensureRSAKeyPair();
    privateKeyPromise = jose.importPKCS8(privateKeyPem, 'RS256');
  }
  return privateKeyPromise;
}

async function getPublicKey(): Promise<jose.KeyLike> {
  if (!publicKeyPromise) {
    const { publicKeyPem } = ensureRSAKeyPair();
    publicKeyPromise = jose.importSPKI(publicKeyPem, 'RS256');
  }
  return publicKeyPromise;
}

export async function signAccessToken(userId: string, role: string = 'Owner', email?: string): Promise<string> {
  const privateKey = await getPrivateKey();
  const expiryString = `${env.ACCESS_TOKEN_EXPIRY_MINUTES}m`;

  const jwt = await new jose.SignJWT({ sub: userId, role, email })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiryString)
    .sign(privateKey);

  return jwt;
}

/**
 * Verifies and decodes an RS256 JWT access token using the public key.
 * Throws an error if token is expired, tampered, or invalid.
 */
export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const publicKey = await getPublicKey();

  const { payload } = await jose.jwtVerify(token, publicKey, {
    algorithms: ['RS256'],
  });

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Invalid token payload: missing sub claim');
  }

  return payload as AccessTokenPayload;
}

/**
 * Signs a short-lived 5-minute pre-auth token for 2FA verification.
 */
export async function signPreAuthToken(userId: string): Promise<string> {
  const privateKey = await getPrivateKey();

  return await new jose.SignJWT({ sub: userId, scope: '2fa_pending' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}
