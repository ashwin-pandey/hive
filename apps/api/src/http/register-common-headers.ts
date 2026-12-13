import type { FastifyInstance } from 'fastify';

const isApiPath = (url: string): boolean => {
  const path = url.split('?')[0] ?? '';
  return path === '/v1' || path.startsWith('/v1/');
};

export function registerCommonHeaders(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Request-Id', request.id);
  });
  app.addHook('onSend', async (request, reply, payload) => {
    if (isApiPath(request.url)) {
      if (!reply.hasHeader('cache-control')) reply.header('Cache-Control', 'no-store');
      reply.header('X-Content-Type-Options', 'nosniff');
    }
    return payload;
  });
}
