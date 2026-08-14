import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eq, count, and } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users, organizations } from '../db/schema.js';
import { recordActivity } from '../utils/telemetry.js';

export async function organizationRoutes(fastify: FastifyInstance) {
  /**
   * GET /organizations
   * Returns list of all available organizations with real-time PostgreSQL user member counts.
   */
  fastify.get('/organizations', async (request: FastifyRequest, reply: FastifyReply) => {
    let orgList = await db.select().from(organizations);

    // Query real-time member counts from users table
    const userCounts = await db
      .select({
        organization: users.organization,
        count: count(),
      })
      .from(users)
      .groupBy(users.organization);

    const countsMap = new Map<string, number>();
    userCounts.forEach((row) => {
      if (row.organization) {
        countsMap.set(row.organization, Number(row.count));
      }
    });

    // Ensure any organization present in users table (except 'None') is represented
    const existingOrgNames = new Set(orgList.map((o) => o.name));
    userCounts.forEach((row) => {
      if (row.organization && row.organization !== 'None' && !existingOrgNames.has(row.organization)) {
        orgList.push({
          id: row.organization.toLowerCase().replace(/\s+/g, '-'),
          name: row.organization,
          slug: row.organization.toLowerCase().replace(/\s+/g, '-'),
          description: 'Organization workspace',
          membersCount: Number(row.count),
          createdAt: new Date(),
        } as any);
      }
    });

    const enrichedOrgs = orgList
      .filter((org) => org.name !== 'None')
      .map((org) => ({
        ...org,
        membersCount: countsMap.get(org.name) || 1,
      }));

    return reply.send({ organizations: enrichedOrgs });
  });

  /**
   * POST /organizations/join
   * Joins an existing organization or switches active workspace.
   * Retains user's assigned role in organization_members if switching back to an existing membership!
   */
  fastify.post<{ Body: { organizationName: string; userId?: string } }>(
    '/organizations/join',
    async (request, reply) => {
      const { organizationName, userId } = request.body || {};

      if (!organizationName || organizationName === 'None') {
        return reply.status(400).send({ error: 'Bad Request', message: 'Valid organizationName is required' });
      }

      const targetUserId = userId || (request as any).user?.sub;
      if (!targetUserId) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'User identifier required' });
      }

      const [user] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
      if (!user) {
        return reply.status(404).send({ error: 'Not Found', message: 'User not found' });
      }

      const { organizationMembers } = await import('../db/schema.js');

      // Ensure org exists in organizations table
      let [targetOrgObj] = await db.select().from(organizations).where(eq(organizations.name, organizationName)).limit(1);
      if (!targetOrgObj) {
        const slug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        try {
          const [inserted] = await db.insert(organizations).values({ name: organizationName, slug, description: 'Organization workspace' }).returning();
          targetOrgObj = inserted;
        } catch {
          [targetOrgObj] = await db.select().from(organizations).where(eq(organizations.name, organizationName)).limit(1);
        }
      }

      // Determine or retain stored role in organization_members for this organization
      let assignedRole = user.role === 'SuperAdmin' ? 'SuperAdmin' : 'Viewer';

      if (targetOrgObj) {
        const [existingMember] = await db
          .select()
          .from(organizationMembers)
          .where(and(eq(organizationMembers.organizationId, targetOrgObj.id), eq(organizationMembers.userId, user.id)))
          .limit(1);

        if (existingMember) {
          // RETAIN PER-ORGANIZATION ROLE!
          assignedRole = existingMember.role;
        } else {
          // New membership for this organization
          await db.insert(organizationMembers).values({
            organizationId: targetOrgObj.id,
            userId: user.id,
            role: assignedRole,
          }).onConflictDoNothing();
        }
      }

      await db
        .update(users)
        .set({
          organization: organizationName,
          role: assignedRole,
        })
        .where(eq(users.id, targetUserId));

      await recordActivity(
        `Switched to Organization '${organizationName}' (Role: ${assignedRole})`,
        user.email,
        request.ip,
        'success',
        user.id
      );

      return reply.send({
        message: `Successfully switched to ${organizationName} as ${assignedRole}`,
        user: { ...user, organization: organizationName, role: assignedRole },
      });
    }
  );

  /**
   * POST /organizations/create
   * Creates a new organization and assigns creator as 'Owner' (or preserves SuperAdmin).
   * Stores 'Owner' role in organization_members table.
   */
  fastify.post<{ Body: { name: string; description?: string; userId?: string } }>(
    '/organizations/create',
    async (request, reply) => {
      const { name, description, userId } = request.body || {};

      if (!name || !name.trim() || name.trim() === 'None') {
        return reply.status(400).send({ error: 'Bad Request', message: 'Valid organization name is required' });
      }

      const trimmedName = name.trim();
      const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

      let targetOrgObj: any;
      try {
        const [inserted] = await db
          .insert(organizations)
          .values({
            name: trimmedName,
            slug,
            description: description || 'Custom Organization',
            membersCount: 1,
          })
          .returning();
        targetOrgObj = inserted;
      } catch {
        [targetOrgObj] = await db.select().from(organizations).where(eq(organizations.name, trimmedName)).limit(1);
      }

      const targetUserId = userId || (request as any).user?.sub;
      let assignedRole = 'Owner';

      if (targetUserId) {
        const [user] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
        if (user) {
          assignedRole = user.role === 'SuperAdmin' ? 'SuperAdmin' : 'Owner';
          await db
            .update(users)
            .set({
              organization: trimmedName,
              role: assignedRole,
            })
            .where(eq(users.id, targetUserId));

          if (targetOrgObj) {
            const { organizationMembers } = await import('../db/schema.js');
            await db.insert(organizationMembers).values({
              organizationId: targetOrgObj.id,
              userId: user.id,
              role: assignedRole,
            }).onConflictDoNothing();
          }
        }
      }

      return reply.send({
        message: `Organization '${trimmedName}' created successfully`,
        organization: { name: trimmedName, slug, description },
      });
    }
  );

  /**
   * POST /organizations/leave
   * User leaves their current organization.
   * Clears member records, refresh tokens, passkeys, and oauth accounts.
   * PRESERVES AUDIT LOGS INTACT for security audit compliance.
   */
  fastify.post<{ Body: { userId?: string } }>('/organizations/leave', async (request, reply) => {
    const authHeader = request.headers.authorization;
    let targetUserId = request.body?.userId;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const { verifyAccessToken } = await import('../utils/jwt.js');
        const token = authHeader.substring(7);
        const payload = await verifyAccessToken(token);
        if (payload?.sub) {
          targetUserId = payload.sub as string;
        }
      } catch {}
    }

    if (!targetUserId) {
      return reply.status(401).send({ error: 'Unauthorized', message: 'User identifier required to leave organization' });
    }

    const [user] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!user) {
      return reply.status(404).send({ error: 'Not Found', message: 'User not found' });
    }

    const currentOrg = user.organization || 'None';

    // 1. Remove from organization_members table
    const { organizationMembers, refreshTokens, passkeys, oauthAccounts } = await import('../db/schema.js');
    await db.delete(organizationMembers).where(eq(organizationMembers.userId, user.id));

    // 2. Revoke user active sessions and refresh tokens
    await db.delete(refreshTokens).where(eq(refreshTokens.userId, user.id));

    // 3. Delete passkeys & oauth accounts linked to user
    await db.delete(passkeys).where(eq(passkeys.userId, user.id));
    await db.delete(oauthAccounts).where(eq(oauthAccounts.userId, user.id));

    // 4. Update user record: set organization to 'None', role to Viewer (or preserve SuperAdmin)
    const newRole = user.role === 'SuperAdmin' ? 'SuperAdmin' : 'Viewer';
    await db
      .update(users)
      .set({
        organization: 'None',
        role: newRole,
      })
      .where(eq(users.id, user.id));

    // 5. PRESERVE AUDIT LOGS INTACT for security compliance & record leave event
    await recordActivity(
      `Left Organization '${currentOrg}'. User sessions & tokens cleared. Security audit logs retained.`,
      user.email,
      request.ip,
      'warning',
      user.id
    );

    return reply.send({
      message: `Successfully left organization '${currentOrg}'. Sessions cleared. Security audit logs retained.`,
      user: { ...user, organization: 'None', role: newRole },
    });
  });
}
