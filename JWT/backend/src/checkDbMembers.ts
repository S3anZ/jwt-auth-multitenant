import { initTables } from './db/initDb.js';
import { db } from './db/index.js';
import { organizationMembers, users, organizations } from './db/schema.js';

async function checkAndBackfill() {
  console.log('🔍 Initializing DB tables and backfilling memberships...');
  await initTables();

  const members = await db.select().from(organizationMembers);
  const userList = await db.select().from(users);
  const orgList = await db.select().from(organizations);

  console.log(`📊 DB Status Report:`);
  console.log(`- Total Organizations: ${orgList.length}`);
  console.log(`- Total Users: ${userList.length}`);
  console.log(`- Total Organization Members: ${members.length}`);

  members.forEach((m) => {
    console.log(`  🔹 Member ID: ${m.id} | OrgID: ${m.organizationId} | UserID: ${m.userId} | Role: ${m.role}`);
  });

  process.exit(0);
}

checkAndBackfill();
