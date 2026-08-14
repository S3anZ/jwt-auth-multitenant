import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import dotenv from 'dotenv';
import fastifyCors from '@fastify/cors';
import authPlugin from './plugins/auth.js';
import { authRoutes } from './routes/auth.js';
import { protectedRoutes } from './routes/me.js';
import { telemetryRoutes } from './routes/telemetry.js';
import { twoFactorRoutes } from './routes/two-factor.js';
import { passkeyRoutes } from './routes/passkeys.js';
import { oauthRoutes } from './routes/oauth.js';
import { rateLimitRoutes } from './routes/rateLimit.js';
import { organizationRoutes } from './routes/organizations.js';
import { superadminRoutes } from './routes/superadmin.js';
import { ensureSuperAdminUser } from './db/seed.js';
import { initTables } from './db/initDb.js';
import { env } from './config/env.js';

dotenv.config();

const PORT = env.PORT;
const HOST = env.HOST;

export async function buildApp() {
  const fastify = Fastify({
    logger: true,
  });

  // Verify and initialize PostgreSQL tables on boot
  await initTables();

  // Seed default SuperAdmin user on boot
  await ensureSuperAdminUser();

  // Register CORS
  await fastify.register(fastifyCors, {
    origin: (origin, cb) => {
      // Allow localhost and requests without origin (like mobile/curl)
      cb(null, true);
    },
    credentials: true,
  });

  // Register cookie parser
  await fastify.register(fastifyCookie, {
    secret: env.COOKIE_SECRET,
  });

  // Register authentication plugin
  await fastify.register(authPlugin);

  // Register routes
  await fastify.register(authRoutes);
  await fastify.register(protectedRoutes);
  await fastify.register(telemetryRoutes);
  await fastify.register(twoFactorRoutes);
  await fastify.register(passkeyRoutes);
  await fastify.register(oauthRoutes);
  await fastify.register(rateLimitRoutes);
  await fastify.register(organizationRoutes);
  await fastify.register(superadminRoutes);

  return fastify;
}

async function start() {
  try {
    const app = await buildApp();
    await app.listen({ port: PORT, host: HOST });
    console.log(`🚀 Server listening on http://${HOST}:${PORT}`);
  } catch (err) {
    console.error('Error starting server:', err);
    process.exit(1);
  }
}

// If executed directly, run start()
if (process.argv[1] && process.argv[1].endsWith('app.ts')) {
  start();
}
