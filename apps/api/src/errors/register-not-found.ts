import type { FastifyInstance } from 'fastify';
import { buildProblem } from './problem-body';

export function registerNotFound(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0];
    const { status, body } = buildProblem('not_found', `No route for ${request.method} ${path}.`, request.id);
    return reply.status(status).header('Content-Type', 'application/problem+json; charset=utf-8').send(JSON.stringify(body));
  });
}
