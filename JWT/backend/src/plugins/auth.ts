import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { verifyAccessToken, AccessTokenPayload } from '../utils/jwt.js';

declare module 'fastify' {
  interface FastifyRequest {
    user?: AccessTokenPayload;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export default fp(async (fastify: FastifyInstance) => {
  fastify.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const authHeader = request.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'Missing or malformed Authorization header' });
      }

      const token = authHeader.split(' ')[1];
      const payload = await verifyAccessToken(token);

      // Attach decoded user payload to request object
      request.user = payload;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid token';
      return reply.status(401).send({ error: 'Unauthorized', message });
    }
  });
});
