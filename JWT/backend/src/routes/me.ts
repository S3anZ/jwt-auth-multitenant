import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { eq, and } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { recordActivity } from '../utils/telemetry.js';
import { REFRESH_TOKEN_COOKIE_NAME } from '../routes/auth.js';
import { requireRole } from '../middleware/rbac.js';

export async function protectedRoutes(fastify: FastifyInstance) {
  /**
   * GET /me - Protected Route
   * Requires valid Bearer access token in Authorization header.
   */
  fastify.get(
    '/me',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;

      if (!userId) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'User not authenticated' });
      }

      // Fetch user profile from DB (excluding passwordHash)
      const [user] = await db
        .select({
          id: users.id,
          email: users.email,
          avatarUrl: users.avatarUrl,
          organization: users.organization,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) {
        return reply.status(404).send({ error: 'Not Found', message: 'User profile not found' });
      }

      return reply.send({
        user,
        tokenClaims: request.user,
      });
    }
  );

  /**
   * PATCH /me/profile - Protected Route
   * Updates user organization and role in PostgreSQL.
   */
  fastify.patch(
    '/me/profile',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { organization, role } = (request.body || {}) as { organization?: string; role?: string };

      if (!userId) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'User not authenticated' });
      }

      await db
        .update(users)
        .set({
          organization: organization || 'None',
          role: role || 'Viewer',
        })
        .where(eq(users.id, userId));

      const [user] = await db
        .select({ email: users.email, organization: users.organization, role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      await recordActivity('Organization Profile Updated', user?.email || 'user', request.ip, 'success', userId);

      return reply.send({
        message: 'Organization profile updated in PostgreSQL',
        user,
      });
    }
  );

  /**
   * PATCH /me/avatar - Protected Route
   * Updates or replaces user avatar photo in PostgreSQL.
   */
  fastify.patch(
    '/me/avatar',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;
      const { avatarUrl } = (request.body || {}) as { avatarUrl?: string };

      if (!userId) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'User not authenticated' });
      }

      if (!avatarUrl || typeof avatarUrl !== 'string') {
        return reply.status(400).send({ error: 'Bad Request', message: 'Avatar image data is required' });
      }

      // Update avatarUrl in PostgreSQL (replacing old avatar)
      await db
        .update(users)
        .set({ avatarUrl })
        .where(eq(users.id, userId));

      const [user] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      await recordActivity('Profile Avatar Updated', user?.email || 'user', request.ip, 'success', userId);

      return reply.send({
        message: 'Avatar photo updated successfully in PostgreSQL',
        avatarUrl,
      });
    }
  );

  /**
   * DELETE /me - Protected Route
   * Permanently deletes the logged-in user account from PostgreSQL and revokes all sessions.
   */
  fastify.delete(
    '/me',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;

      if (!userId) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'User not authenticated' });
      }

      // Fetch user email for logging before deletion
      const [user] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!user) {
        return reply.status(404).send({ error: 'Not Found', message: 'User account not found' });
      }

      // Record activity log before deleting user record
      await recordActivity('Account Self-Deleted', user.email, request.ip, 'danger', userId);

      // Delete user from PostgreSQL (cascades to refreshTokens and auditLogs)
      await db.delete(users).where(eq(users.id, userId));

      // Clear httpOnly refresh token cookie
      reply.clearCookie(REFRESH_TOKEN_COOKIE_NAME, { path: '/auth' });

      return reply.send({
        message: 'Account permanently deleted from PostgreSQL database',
        deletedUserId: userId,
      });
    }
  );

  /**
   * GET /me/organization-members - Protected Route
   * Returns all users belonging to the same Organization in PostgreSQL.
   */
  fastify.get(
    '/me/organization-members',
    { onRequest: [fastify.authenticate] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const userId = request.user?.sub;

      if (!userId) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'User not authenticated' });
      }

      // 1. Get current user's organization
      const [currentUser] = await db
        .select({ organization: users.organization })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      const targetOrg = currentUser?.organization || 'None';
      const { organizations, organizationMembers } = await import('../db/schema.js');
      const [orgRec] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.name, targetOrg)).limit(1);

      // Fetch users whose active organization is targetOrg
      const directUsers = await db
        .select({
          id: users.id,
          email: users.email,
          avatarUrl: users.avatarUrl,
          organization: users.organization,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.organization, targetOrg));

      // Fetch users linked via organization_members for orgRec.id
      let memberRows: any[] = [];
      if (orgRec) {
        memberRows = await db
          .select({
            id: users.id,
            email: users.email,
            avatarUrl: users.avatarUrl,
            organization: users.organization,
            role: organizationMembers.role,
            createdAt: users.createdAt,
          })
          .from(organizationMembers)
          .innerJoin(users, eq(organizationMembers.userId, users.id))
          .where(eq(organizationMembers.organizationId, orgRec.id));
      }

      // Combine both sources & deduplicate by user ID
      const uniqueMembersMap = new Map<string, any>();

      directUsers.forEach((u) => {
        uniqueMembersMap.set(u.id, u);
      });

      memberRows.forEach((m) => {
        const existing = uniqueMembersMap.get(m.id);
        uniqueMembersMap.set(m.id, {
          ...m,
          role: m.role || existing?.role || 'Viewer',
        });
      });

      const members = Array.from(uniqueMembersMap.values());

      return reply.send({
        organization: targetOrg,
        totalMembers: members.length,
        members,
      });
    }
  );

  /**
   * PATCH /me/organization-members/:memberId/role
   * Updates the role of a member in PostgreSQL (SuperAdmin, Owner, or Admin only).
   */
  fastify.patch<{ Params: { memberId: string }; Body: { role: string } }>(
    '/me/organization-members/:memberId/role',
    { preHandler: [requireRole(['SuperAdmin', 'Owner', 'Admin'])] },
    async (request, reply) => {
      const { memberId } = request.params;
      const { role } = request.body || {};
      const callerRole = (request as any).user?.role;

      if (!role || !['Owner', 'Admin', 'Developer', 'Viewer'].includes(role)) {
        return reply.status(400).send({ error: 'Bad Request', message: 'Valid role is required' });
      }

      // Query target member
      const [targetMember] = await db.select().from(users).where(eq(users.id, memberId)).limit(1);
      if (!targetMember) {
        return reply.status(404).send({ error: 'Not Found', message: 'Member not found' });
      }

      // Non-SuperAdmins cannot modify Owner roles
      if (targetMember.role === 'Owner' && callerRole !== 'SuperAdmin') {
        return reply.status(403).send({ error: 'Forbidden', message: 'Only SuperAdmin can modify an Organization Owner role' });
      }

      await db
        .update(users)
        .set({ role })
        .where(eq(users.id, memberId));

      // Sync role into organization_members table for per-org role persistence
      if (targetMember.organization) {
        const { organizationMembers, organizations } = await import('../db/schema.js');
        const [orgObj] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.name, targetMember.organization)).limit(1);
        if (orgObj) {
          await db
            .update(organizationMembers)
            .set({ role })
            .where(and(eq(organizationMembers.organizationId, orgObj.id), eq(organizationMembers.userId, memberId)));
        }
      }

      await recordActivity(
        `Updated Role for ${targetMember.email} to ${role}`,
        (request as any).user?.email || 'admin',
        request.ip,
        'success',
        memberId
      );

      return reply.send({
        message: `Updated ${targetMember.email} role to ${role}`,
        member: { id: memberId, email: targetMember.email, role },
      });
    }
  );
}
