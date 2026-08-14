import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { db } from './index.js';
import { users } from './schema.js';
import { env } from '../config/env.js';

/**
 * Ensures the default SuperAdmin user account exists in PostgreSQL on startup.
 */
export async function ensureSuperAdminUser(forceRecreate: boolean = false) {
  const superAdminEmail = env.SUPERADMIN_EMAIL;
  const superAdminPassword = env.SUPERADMIN_PASSWORD;

  try {
    if (forceRecreate) {
      const { organizationMembers } = await import('./schema.js');
      const [existing] = await db.select().from(users).where(eq(users.email, superAdminEmail)).limit(1);
      if (existing) {
        await db.delete(organizationMembers).where(eq(organizationMembers.userId, existing.id));
        await db.delete(users).where(eq(users.id, existing.id));
      }
    }

    const [existing] = await db.select().from(users).where(eq(users.email, superAdminEmail)).limit(1);
    if (existing) {
      if (existing.role !== 'SuperAdmin') {
        await db.update(users).set({ role: 'SuperAdmin' }).where(eq(users.id, existing.id));
      }
      return;
    }

    const passwordHash = await argon2.hash(superAdminPassword);
    await db.insert(users).values({
      email: superAdminEmail,
      passwordHash,
      organization: 'None',
      role: 'SuperAdmin',
    });
    console.log('👑 SuperAdmin account seeded freshly: supadm@gmail.com / supadm@gmail.com');
  } catch (err) {
    console.warn('Failed to seed SuperAdmin account:', err);
  }
}
