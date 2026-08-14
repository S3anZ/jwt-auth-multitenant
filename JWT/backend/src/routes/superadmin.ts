import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eq, count } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users, organizations, auditLogs } from '../db/schema.js';
import { requireRole } from '../middleware/rbac.js';
import { recordActivity } from '../utils/telemetry.js';

export async function superadminRoutes(fastify: FastifyInstance) {
  /**
   * GET /superadmin/stats
   * Returns master platform metrics (SuperAdmin Only).
   */
  fastify.get(
    '/superadmin/stats',
    { preHandler: [requireRole(['SuperAdmin'])] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const [allUsers] = await db.select({ count: count() }).from(users);
      const [allOrgs] = await db.select({ count: count() }).from(organizations);
      const [allEvents] = await db.select({ count: count() }).from(auditLogs);

      return reply.send({
        stats: {
          totalUsers: Number(allUsers?.count || 0),
          totalOrganizations: Number(allOrgs?.count || 0),
          totalAuditEvents: Number(allEvents?.count || 0),
          nodeEnvironment: process.env.NODE_ENV || 'development',
          databaseEngine: 'PostgreSQL 16 (Drizzle ORM)',
          jwtIssuer: 'https://auth.deploycore.io',
        },
      });
    }
  );

  /**
   * GET /superadmin/users
   * Returns all platform users across all organizations (SuperAdmin Only).
   */
  fastify.get(
    '/superadmin/users',
    { preHandler: [requireRole(['SuperAdmin'])] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userList = await db
        .select({
          id: users.id,
          email: users.email,
          avatarUrl: users.avatarUrl,
          organization: users.organization,
          role: users.role,
          totpEnabled: users.totpEnabled,
          createdAt: users.createdAt,
        })
        .from(users);

      return reply.send({ users: userList });
    }
  );

  /**
   * PATCH /superadmin/users/:userId/role
   * Master role promotion / demotion / organization transfer (SuperAdmin Only).
   */
  fastify.patch<{ Params: { userId: string }; Body: { role?: string; organization?: string } }>(
    '/superadmin/users/:userId/role',
    { preHandler: [requireRole(['SuperAdmin'])] },
    async (request, reply) => {
      const { userId } = request.params;
      const { role, organization: targetOrg } = request.body || {};

      const [targetUser] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!targetUser) {
        return reply.status(404).send({ error: 'Not Found', message: 'User not found' });
      }

      const updateData: Record<string, any> = {};
      if (role && ['SuperAdmin', 'Owner', 'Admin', 'Developer', 'Viewer'].includes(role)) {
        updateData.role = role;
      }
      if (targetOrg && targetOrg.trim()) {
        updateData.organization = targetOrg.trim();
      }

      if (Object.keys(updateData).length === 0) {
        return reply.status(400).send({ error: 'Bad Request', message: 'No valid role or organization provided' });
      }

      await db.update(users).set(updateData).where(eq(users.id, userId));

      await recordActivity(
        `SuperAdmin Master Update for ${targetUser.email}: ${JSON.stringify(updateData)}`,
        (request as any).user?.email || 'superadmin@deploycore.io',
        request.ip,
        'success',
        userId
      );

      return reply.send({
        message: `Master update executed for ${targetUser.email}`,
        user: { ...targetUser, ...updateData },
      });
    }
  );

  /**
   * DELETE /superadmin/users/:userId
   * Emergency account eviction from PostgreSQL (SuperAdmin Only).
   */
  fastify.delete<{ Params: { userId: string } }>(
    '/superadmin/users/:userId',
    { preHandler: [requireRole(['SuperAdmin'])] },
    async (request, reply) => {
      const { userId } = request.params;
      const callerId = (request as any).user?.sub;

      if (userId === callerId) {
        return reply.status(400).send({ error: 'Bad Request', message: 'SuperAdmin cannot evict their own active account' });
      }

      const [targetUser] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!targetUser) {
        return reply.status(404).send({ error: 'Not Found', message: 'User account not found' });
      }

      await db.delete(users).where(eq(users.id, userId));

      await recordActivity(
        `SuperAdmin Evicted User ${targetUser.email} from Database`,
        (request as any).user?.email || 'superadmin@deploycore.io',
        request.ip,
        'danger',
        userId
      );

      return reply.send({
        message: `Account ${targetUser.email} successfully evicted from PostgreSQL`,
        evictedUserId: userId,
      });
    }
  );
}
