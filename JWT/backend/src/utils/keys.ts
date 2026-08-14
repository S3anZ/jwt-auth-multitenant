import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const KEYS_DIR = path.resolve(process.cwd(), 'keys');
const PRIVATE_KEY_PATH = path.resolve(process.cwd(), process.env.JWT_PRIVATE_KEY_PATH || './keys/private.pem');
const PUBLIC_KEY_PATH = path.resolve(process.cwd(), process.env.JWT_PUBLIC_KEY_PATH || './keys/public.pem');

export function ensureRSAKeyPair(): { privateKeyPem: string; publicKeyPem: string } {
  if (fs.existsSync(PRIVATE_KEY_PATH) && fs.existsSync(PUBLIC_KEY_PATH)) {
    return {
      privateKeyPem: fs.readFileSync(PRIVATE_KEY_PATH, 'utf-8'),
      publicKeyPem: fs.readFileSync(PUBLIC_KEY_PATH, 'utf-8'),
    };
  }

  // Ensure keys directory exists
  const targetDir = path.dirname(PRIVATE_KEY_PATH);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  // Generate 2048-bit RSA key pair
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  fs.writeFileSync(PRIVATE_KEY_PATH, privateKey);
  fs.writeFileSync(PUBLIC_KEY_PATH, publicKey);

  return {
    privateKeyPem: privateKey,
    publicKeyPem: publicKey,
  };
}
