import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { rateLimiter } from '../services/rateLimiter.js';
import { requireRole } from '../middleware/rbac.js';

export async function rateLimitRoutes(fastify: FastifyInstance) {
  /**
   * GET /telemetry/rate-limits
   * Returns live rate limiter telemetry, attack counters, and active lockouts.
   */
  fastify.get('/telemetry/rate-limits', async (request: FastifyRequest, reply: FastifyReply) => {
    const data = rateLimiter.getTelemetryStats();
    return reply.send(data);
  });

  /**
   * POST /telemetry/rate-limits/unlock
   * Manually unlocks an IP address from active brute-force lockouts (Owner & Admin only).
   */
  fastify.post<{ Body: { ip: string } }>(
    '/telemetry/rate-limits/unlock',
    { preHandler: [requireRole(['Owner', 'Admin'])] },
    async (request, reply) => {
      const { ip } = request.body || {};
      if (!ip) {
        return reply.status(400).send({ error: 'Bad Request', message: 'IP address is required' });
      }

      const unlocked = await rateLimiter.unlockIp(ip);
      if (!unlocked) {
        return reply.status(404).send({ error: 'Not Found', message: `IP ${ip} was not currently locked out.` });
      }

      return reply.send({ message: `IP address ${ip} successfully unlocked.` });
    }
  );

  /**
   * POST /telemetry/rate-limits/simulate-attack
   * Helper endpoint to simulate a brute-force attack (Owner & Admin only).
   */
  fastify.post<{ Body: { ip?: string; email?: string } }>(
    '/telemetry/rate-limits/simulate-attack',
    { preHandler: [requireRole(['Owner', 'Admin'])] },
    async (request, reply) => {
      const targetIp = request.body?.ip || request.ip || '192.168.1.100';
      const targetEmail = request.body?.email || 'attacker@bruteforce-test.io';

      let lastResult;
      for (let i = 0; i < 5; i++) {
        lastResult = await rateLimiter.recordFailedAttempt(targetIp, targetEmail, request.headers['user-agent']);
      }

      return reply.send({
        message: `Simulated 5 brute-force attempts on ${targetIp} (${targetEmail})`,
        result: lastResult,
        telemetry: rateLimiter.getTelemetryStats(),
      });
    }
  );
}
