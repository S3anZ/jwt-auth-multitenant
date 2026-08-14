import { queryClient } from './index.js';

export async function initTables() {
  try {
    await queryClient`
      CREATE TABLE IF NOT EXISTS organizations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        description TEXT,
        members_count INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;

    await queryClient`
      CREATE TABLE IF NOT EXISTS organization_members (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'Viewer',
        joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;



    // Purge duplicate rows in organization_members keeping only 1 unique pair
    await queryClient`
      DELETE FROM organization_members a
      USING organization_members b
      WHERE a.id < b.id 
        AND a.organization_id = b.organization_id 
        AND a.user_id = b.user_id;
    `;

    // Ensure UNIQUE index exists on (organization_id, user_id)
    await queryClient`
      CREATE UNIQUE INDEX IF NOT EXISTS org_members_org_user_unique_idx ON organization_members(organization_id, user_id);
    `;

    // Backfill organization_members table for existing users without duplicates
    await queryClient`
      INSERT INTO organization_members (organization_id, user_id, role)
      SELECT o.id, u.id, COALESCE(u.role, 'Viewer')
      FROM users u
      JOIN organizations o ON u.organization = o.name
      WHERE u.organization IS NOT NULL AND u.organization != 'None'
      ON CONFLICT (organization_id, user_id) DO NOTHING;
    `;

    // Ensure B-Tree performance indexes exist for instant lookups
    await queryClient`
      CREATE INDEX IF NOT EXISTS users_organization_idx ON users(organization);
      CREATE INDEX IF NOT EXISTS users_created_at_idx ON users(created_at);
      CREATE INDEX IF NOT EXISTS org_members_org_id_idx ON organization_members(organization_id);
      CREATE INDEX IF NOT EXISTS org_members_user_id_idx ON organization_members(user_id);
      CREATE INDEX IF NOT EXISTS refresh_tokens_hash_idx ON refresh_tokens(token_hash);
      CREATE INDEX IF NOT EXISTS refresh_tokens_user_id_idx ON refresh_tokens(user_id);
      CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs(created_at);
      CREATE INDEX IF NOT EXISTS audit_logs_user_id_idx ON audit_logs(user_id);
      CREATE INDEX IF NOT EXISTS passkeys_user_id_idx ON passkeys(user_id);
      CREATE INDEX IF NOT EXISTS oauth_accounts_user_id_idx ON oauth_accounts(user_id);
    `;

    console.log('✅ PostgreSQL tables verified, performance B-Tree indexes created & organization_members backfilled');
  } catch (err) {
    console.warn('Notice when verifying tables:', err);
  }
}
