import { queryClient, db } from './index.js';
import { users, organizations, organizationMembers } from './schema.js';
import { ensureSuperAdminUser } from './seed.js';

async function resetDatabase() {
  console.log('💥 Nuking all database records for a 100% fresh start...');
  try {
    // Truncate all tables in PostgreSQL
    await queryClient`
      TRUNCATE TABLE 
        oauth_accounts, 
        passkeys, 
        audit_logs, 
        refresh_tokens, 
        organization_members, 
        organizations, 
        users 
      RESTART IDENTITY CASCADE;
    `;
    console.log('✅ All PostgreSQL table records truncated cleanly.');

    // Seed default SuperAdmin user freshly
    await ensureSuperAdminUser(true);

    console.log('🎉 DATABASE NUKED & RE-SEEDED FRESLY! READY FOR NEW USERS & ORGANIZATIONS.');
  } catch (err) {
    console.error('Failed to reset database:', err);
  } finally {
    process.exit(0);
  }
}

resetDatabase();
