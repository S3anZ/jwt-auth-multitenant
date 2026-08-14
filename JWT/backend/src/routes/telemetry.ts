import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eq, inArray } from 'drizzle-orm';
import { getSystemTelemetry, getActivityLogsFromDB, getEnvVars, addEnvVar, recordActivity } from '../utils/telemetry.js';
import { requireRole } from '../middleware/rbac.js';

export async function telemetryRoutes(fastify: FastifyInstance) {
  /**
   * GET /telemetry/system
   * Returns live server system metrics: uptime, memory, CPU count, total requests, DB connection health.
   */
  fastify.get('/telemetry/system', async (request: FastifyRequest, reply: FastifyReply) => {
    const data = getSystemTelemetry();
    return reply.send(data);
  });

  /**
   * GET /telemetry/activity
   * Returns real-time security and auth event logs queried directly from PostgreSQL audit_logs table.
   */
  fastify.get('/telemetry/activity', async (request: FastifyRequest, reply: FastifyReply) => {
    const logs = await getActivityLogsFromDB();
    return reply.send({ logs });
  });

  /**
   * GET /telemetry/config
   * Returns live system configuration settings.
   */
  fastify.get('/telemetry/config', async (request: FastifyRequest, reply: FastifyReply) => {
    const { env } = await import('../config/env.js');
    return reply.send({ config: env });
  });

  /**
   * PATCH /telemetry/config
   * Live system configuration editor (Owner Role Only).
   */
  fastify.patch<{ Body: Record<string, any> }>(
    '/telemetry/config',
    { preHandler: [requireRole(['Owner'])] },
    async (request, reply) => {
      const { updateSystemConfig } = await import('../config/env.js');
      const updated = updateSystemConfig(request.body || {});
      const email = (request as any).user?.email || 'admin@deploycore.io';
      await recordActivity('Live System Config Updated', email, request.ip, 'success');
      return reply.send({ message: 'Live system configuration updated', config: updated });
    }
  );

  /**
   * GET /telemetry/env-vars
   * Returns real server environment variables and secrets.
   */
  fastify.get('/telemetry/env-vars', async (request: FastifyRequest, reply: FastifyReply) => {
    const envVars = getEnvVars();
    return reply.send({ envVars });
  });

  /**
   * POST /telemetry/env-vars
   * Creates a new real server environment variable secret.
   */
  fastify.post(
    '/telemetry/env-vars',
    async (request: FastifyRequest<{ Body: { name: string; value: string; isSecret: boolean } }>, reply: FastifyReply) => {
      const { name, value, isSecret } = request.body || {};
      if (!name || !value) {
        return reply.status(400).send({ error: 'Bad Request', message: 'Name and value are required' });
      }

      const newItem = addEnvVar(name, value, isSecret ?? true);
      await recordActivity(`Added Environment Secret (${name})`, 'system@deploycore.io', request.ip, 'success');
      return reply.status(201).send({ message: 'Environment variable saved', envVar: newItem });
    }
  );

  /**
   * GET /telemetry/database/rows/:tableName
   * Returns rows for a specific database table, filtered by organization tenant isolation. Sensitive fields are masked.
   */
  fastify.get('/telemetry/database/rows/:tableName', async (request: FastifyRequest, reply: FastifyReply) => {
    const { tableName } = request.params as { tableName: string };
    const { targetOrg } = request.query as { targetOrg?: string };
    const SENSITIVE_FIELDS = ['password_hash', 'token_hash', 'totp_secret', 'backup_codes'];
    const ALLOWED_TABLES = ['users', 'organization_members', 'refresh_tokens', 'audit_logs', 'passkeys', 'oauth_accounts'];

    if (!ALLOWED_TABLES.includes(tableName)) {
      return reply.status(400).send({ error: 'Bad Request', message: `Table "${tableName}" is not queryable.` });
    }

    // Extract bearer token to check user role and organization
    const authHeader = request.headers.authorization;
    let callerRole = 'Viewer';
    let callerOrg = 'None';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const { verifyAccessToken } = await import('../utils/jwt.js');
        const token = authHeader.substring(7);
        const payload = await verifyAccessToken(token);
        if (payload?.sub) {
          const { db } = await import('../db/index.js');
          const { users } = await import('../db/schema.js');
          const [u] = await db.select({ organization: users.organization, role: users.role }).from(users).where(eq(users.id, payload.sub));
          if (u) {
            callerOrg = u.organization || 'None';
            callerRole = u.role || 'Viewer';
          }
        }
      } catch {}
    }

    try {
      const { db } = await import('../db/index.js');
      const schema = await import('../db/schema.js');

      // Fetch org users to filter dependent tables
      const activeOrg = callerRole === 'SuperAdmin' && targetOrg ? targetOrg : callerOrg;
      const filterByOrg = callerRole !== 'SuperAdmin' || (targetOrg && targetOrg !== 'ALL');

      let orgUserIds: string[] = [];
      if (filterByOrg) {
        const directUsers = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.organization, activeOrg));
        const directUserIds = directUsers.map((u) => u.id);

        const [orgRec] = await db.select({ id: schema.organizations.id }).from(schema.organizations).where(eq(schema.organizations.name, activeOrg));
        let memberUserIds: string[] = [];
        if (orgRec) {
          const members = await db.select({ userId: schema.organizationMembers.userId }).from(schema.organizationMembers).where(eq(schema.organizationMembers.organizationId, orgRec.id));
          memberUserIds = members.map((m) => m.userId);
        }

        orgUserIds = Array.from(new Set([...directUserIds, ...memberUserIds]));
      }

      const tableMap: Record<string, any> = {
        users: schema.users,
        organization_members: schema.organizationMembers,
        refresh_tokens: schema.refreshTokens,
        audit_logs: schema.auditLogs,
        passkeys: schema.passkeys,
        oauth_accounts: schema.oauthAccounts,
      };

      const table = tableMap[tableName];
      if (!table) {
        return reply.status(404).send({ error: 'Not Found', message: 'Table not found' });
      }

      let query: any;

      if (filterByOrg) {
        if (tableName === 'users') {
          query = db.select().from(schema.users).where(eq(schema.users.organization, activeOrg));
        } else if (tableName === 'organization_members') {
          const [orgRec] = await db.select({ id: schema.organizations.id }).from(schema.organizations).where(eq(schema.organizations.name, activeOrg));
          if (orgRec) {
            query = db.select().from(schema.organizationMembers).where(eq(schema.organizationMembers.organizationId, orgRec.id));
          } else {
            return reply.send({ tableName, rowCount: 0, rows: [], activeOrg, callerRole });
          }
        } else if (orgUserIds.length > 0) {
          query = db.select().from(table).where(inArray(table.userId, orgUserIds));
        } else {
          // No users in org -> 0 rows
          return reply.send({ tableName, rowCount: 0, rows: [], activeOrg, callerRole });
        }
      } else {
        query = db.select().from(table);
      }

      const rows = await query.limit(100);

      // Mask sensitive fields
      const maskedRows = rows.map((row: Record<string, any>) => {
        const masked: Record<string, any> = {};
        for (const [key, val] of Object.entries(row)) {
          const snakeKey = key.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
          if (SENSITIVE_FIELDS.includes(snakeKey) && val) {
            masked[key] = '••••••••';
          } else {
            masked[key] = val;
          }
        }
        return masked;
      });

      return reply.send({ tableName, rowCount: maskedRows.length, rows: maskedRows, activeOrg, callerRole });
    } catch (err: unknown) {
      return reply.status(500).send({ error: 'Query Error', message: (err as Error).message });
    }
  });

  /**
   * GET /telemetry/database
   * Returns live PostgreSQL schema tables, record counts, and ERD foreign key relation metadata.
   */
  fastify.get('/telemetry/database', async (request: FastifyRequest, reply: FastifyReply) => {
    const { targetOrg } = request.query as { targetOrg?: string };

    const authHeader = request.headers.authorization;
    let callerRole = 'Viewer';
    let callerOrg = 'None';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const { verifyAccessToken } = await import('../utils/jwt.js');
        const token = authHeader.substring(7);
        const payload = await verifyAccessToken(token);
        if (payload?.sub) {
          const { db } = await import('../db/index.js');
          const { users } = await import('../db/schema.js');
          const [u] = await db.select({ organization: users.organization, role: users.role }).from(users).where(eq(users.id, payload.sub));
          if (u) {
            callerOrg = u.organization || 'None';
            callerRole = u.role || 'Viewer';
          }
        }
      } catch {}
    }

    try {
      const { db } = await import('../db/index.js');
      const { users, organizations, organizationMembers, refreshTokens, auditLogs, passkeys, oauthAccounts } = await import('../db/schema.js');

      const activeOrg = callerRole === 'SuperAdmin' && targetOrg ? targetOrg : callerOrg;
      const filterByOrg = callerRole !== 'SuperAdmin' || (targetOrg && targetOrg !== 'ALL');

      let orgUserIds: string[] = [];
      if (filterByOrg) {
        const directUsers = await db.select({ id: users.id }).from(users).where(eq(users.organization, activeOrg));
        const directUserIds = directUsers.map((u) => u.id);

        const [orgRec] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.name, activeOrg));
        let memberUserIds: string[] = [];
        if (orgRec) {
          const members = await db.select({ userId: organizationMembers.userId }).from(organizationMembers).where(eq(organizationMembers.organizationId, orgRec.id));
          memberUserIds = members.map((m) => m.userId);
        }

        orgUserIds = Array.from(new Set([...directUserIds, ...memberUserIds]));
      }

      let usersCount: any[] = [];
      let membersCount: any[] = [];
      let tokensCount: any[] = [];
      let logsCount: any[] = [];
      let passkeysCount: any[] = [];
      let oauthCount: any[] = [];

      if (filterByOrg) {
        usersCount = await db.select().from(users).where(eq(users.organization, activeOrg));
        const [orgRec] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.name, activeOrg));
        if (orgRec) {
          membersCount = await db.select().from(organizationMembers).where(eq(organizationMembers.organizationId, orgRec.id));
        }

        if (orgUserIds.length > 0) {
          [tokensCount, logsCount, passkeysCount, oauthCount] = await Promise.all([
            db.select().from(refreshTokens).where(inArray(refreshTokens.userId, orgUserIds)),
            db.select().from(auditLogs).where(inArray(auditLogs.userId, orgUserIds)),
            db.select().from(passkeys).where(inArray(passkeys.userId, orgUserIds)),
            db.select().from(oauthAccounts).where(inArray(oauthAccounts.userId, orgUserIds)),
          ]);
        }
      } else {
        [usersCount, membersCount, tokensCount, logsCount, passkeysCount, oauthCount] = await Promise.all([
          db.select().from(users),
          db.select().from(organizationMembers),
          db.select().from(refreshTokens),
          db.select().from(auditLogs),
          db.select().from(passkeys),
          db.select().from(oauthAccounts),
        ]);
      }

      const tables = [
        {
          name: 'users',
          displayName: 'Users Table',
          rowCount: usersCount.length,
          primaryKey: 'id',
          columns: [
            { name: 'id', type: 'uuid', primaryKey: true, isNullable: false },
            { name: 'email', type: 'text', isUnique: true, isNullable: false },
            { name: 'password_hash', type: 'text', isNullable: false },
            { name: 'avatar_url', type: 'text', isNullable: true },
            { name: 'organization', type: 'text', defaultValue: 'None' },
            { name: 'role', type: 'text', defaultValue: 'Viewer' },
            { name: 'totp_secret', type: 'text', isNullable: true },
            { name: 'totp_enabled', type: 'boolean', defaultValue: 'false' },
            { name: 'backup_codes', type: 'text', isNullable: true },
            { name: 'created_at', type: 'timestamp with time zone', defaultValue: 'now()' },
          ],
        },
        {
          name: 'organization_members',
          displayName: 'Organization Members Table',
          rowCount: membersCount.length,
          primaryKey: 'id',
          foreignKeys: [
            { column: 'user_id', referencesTable: 'users', referencesColumn: 'id', onDelete: 'CASCADE' }
          ],
          columns: [
            { name: 'id', type: 'uuid', primaryKey: true, isNullable: false },
            { name: 'organization_id', type: 'uuid', isNullable: false },
            { name: 'user_id', type: 'uuid', foreignKey: 'users.id', isNullable: false },
            { name: 'role', type: 'text', defaultValue: 'Viewer', isNullable: false },
            { name: 'joined_at', type: 'timestamp with time zone', defaultValue: 'now()' },
          ],
        },
        {
          name: 'refresh_tokens',
          displayName: 'Refresh Tokens Table',
          rowCount: tokensCount.length,
          primaryKey: 'id',
          foreignKeys: [{ column: 'user_id', referencesTable: 'users', referencesColumn: 'id', onDelete: 'CASCADE' }],
          columns: [
            { name: 'id', type: 'uuid', primaryKey: true, isNullable: false },
            { name: 'user_id', type: 'uuid', foreignKey: 'users.id', isNullable: false },
            { name: 'family_id', type: 'uuid', isNullable: false },
            { name: 'token_hash', type: 'text', isNullable: false },
            { name: 'user_agent', type: 'text', isNullable: true },
            { name: 'ip_address', type: 'text', isNullable: true },
            { name: 'issued_at', type: 'timestamp with time zone', defaultValue: 'now()' },
            { name: 'expires_at', type: 'timestamp with time zone', isNullable: false },
          ],
        },
        {
          name: 'audit_logs',
          displayName: 'Security Audit Logs Table',
          rowCount: logsCount.length,
          primaryKey: 'id',
          foreignKeys: [{ column: 'user_id', referencesTable: 'users', referencesColumn: 'id', onDelete: 'CASCADE' }],
          columns: [
            { name: 'id', type: 'uuid', primaryKey: true, isNullable: false },
            { name: 'user_id', type: 'uuid', foreignKey: 'users.id', isNullable: true },
            { name: 'event', type: 'text', isNullable: false },
            { name: 'email', type: 'text', isNullable: true },
            { name: 'ip_address', type: 'text', isNullable: true },
            { name: 'status', type: 'text', isNullable: false },
            { name: 'created_at', type: 'timestamp with time zone', defaultValue: 'now()' },
          ],
        },
        {
          name: 'passkeys',
          displayName: 'WebAuthn Passkeys Table',
          rowCount: passkeysCount.length,
          primaryKey: 'id',
          foreignKeys: [{ column: 'user_id', referencesTable: 'users', referencesColumn: 'id', onDelete: 'CASCADE' }],
          columns: [
            { name: 'id', type: 'uuid', primaryKey: true, isNullable: false },
            { name: 'user_id', type: 'uuid', foreignKey: 'users.id', isNullable: false },
            { name: 'credential_id', type: 'text', isUnique: true, isNullable: false },
            { name: 'public_key', type: 'text', isNullable: false },
            { name: 'counter', type: 'integer', defaultValue: '0' },
            { name: 'transports', type: 'text', isNullable: true },
            { name: 'device_name', type: 'text', isNullable: true },
            { name: 'created_at', type: 'timestamp with time zone', defaultValue: 'now()' },
          ],
        },
        {
          name: 'oauth_accounts',
          displayName: 'OAuth Social Accounts Table',
          rowCount: oauthCount.length,
          primaryKey: 'id',
          foreignKeys: [{ column: 'user_id', referencesTable: 'users', referencesColumn: 'id', onDelete: 'CASCADE' }],
          columns: [
            { name: 'id', type: 'uuid', primaryKey: true, isNullable: false },
            { name: 'user_id', type: 'uuid', foreignKey: 'users.id', isNullable: false },
            { name: 'provider', type: 'text', isNullable: false },
            { name: 'provider_account_id', type: 'text', isNullable: false },
            { name: 'email', type: 'text', isNullable: true },
            { name: 'avatar_url', type: 'text', isNullable: true },
            { name: 'created_at', type: 'timestamp with time zone', defaultValue: 'now()' },
          ],
        },
      ];

      return reply.send({
        engine: 'PostgreSQL 16 (Alpine)',
        driver: 'Drizzle ORM (node-postgres)',
        tables,
      });
    } catch (err: unknown) {
      return reply.status(500).send({ error: 'Database Telemetry Error', message: (err as Error).message });
    }
  });

  /**
   * GET /telemetry/stream (Server-Sent Events)
   * Broadcasts real-time PostgreSQL table mutations live to UI subscribers.
   */
  fastify.get('/telemetry/stream', (request: FastifyRequest, reply: FastifyReply) => {
    reply.raw.setHeader('Content-Type', 'text/event-stream');
    reply.raw.setHeader('Cache-Control', 'no-cache, no-transform');
    reply.raw.setHeader('Connection', 'keep-alive');
    reply.raw.setHeader('Access-Control-Allow-Origin', '*');

    reply.raw.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    const handleMutation = (payload: any) => {
      try {
        reply.raw.write(`data: ${JSON.stringify({ type: 'db_mutation', ...payload })}\n\n`);
      } catch {}
    };

    import('../utils/dbEvents.js').then(({ dbEvents }) => {
      dbEvents.on('mutation', handleMutation);
      request.raw.on('close', () => {
        dbEvents.off('mutation', handleMutation);
      });
    });
  });
}
