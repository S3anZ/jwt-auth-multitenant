import { FastifyReply, FastifyRequest } from 'fastify';
import { verifyAccessToken } from '../utils/jwt.js';

export type UserRole = 'SuperAdmin' | 'Owner' | 'Admin' | 'Developer' | 'Viewer';

/**
 * Creates a Fastify preHandler hook that enforces role-based access control.
 * Verifies Bearer JWT access token and ensures user.role is in allowedRoles.
 * SuperAdmin role automatically bypasses all restrictions.
 */
export function requireRole(allowedRoles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.status(401).send({
        error: 'Unauthorized',
        message: 'Bearer token missing in Authorization header',
      });
    }

    const token = authHeader.substring(7).trim();
    try {
      const payload = await verifyAccessToken(token);
      const userRole = (payload.role as UserRole) || 'Owner';

      // Attach decoded payload to request
      (request as any).user = payload;

      // SuperAdmin bypasses all role checks
      if (userRole === 'SuperAdmin') {
        return;
      }

      if (!allowedRoles.includes(userRole)) {
        return reply.status(403).send({
          error: 'Forbidden',
          message: `Role '${userRole}' does not have permission to perform this action. Required: ${allowedRoles.join(', ')}`,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid or expired access token';
      return reply.status(401).send({
        error: 'Unauthorized',
        message: msg,
      });
    }
  };
}
