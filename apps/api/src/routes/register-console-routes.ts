import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import fastifyStatic from '@fastify/static';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { rejectUnauthorized } from '../auth/reject-unauthorized';
import { tokenMatches } from '../auth/token';

export async function registerConsoleRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'token' | 'webRoot'>): Promise<void> {
  const sendIndex = async (reply: FastifyReply): Promise<FastifyReply> => {
    if (deps.webRoot === null) throw new ApiError('not_found', 'The console is not installed.');
    const html = await readFile(join(deps.webRoot, 'index.html'), 'utf8');
    return reply.type('text/html; charset=utf-8').send(html);
  };
  app.get('/', async (request, reply) => {
    const t = (request.query as Record<string, unknown>).t;
    if (t === undefined) return sendIndex(reply);
    if (!tokenMatches(t, deps.token)) return rejectUnauthorized(request, reply);
    return reply.code(302).header('Location', '/').header('Set-Cookie', `orch_token=${deps.token}; HttpOnly; SameSite=Strict; Path=/`)
      .header('Cache-Control', 'no-store').send();
  });
  for (const path of ['/runs', '/runs/:runId', '/runs/:runId/plan', '/settings/accounts', '/settings']) {
    app.get(path, async (_request, reply) => sendIndex(reply));
  }
  if (deps.webRoot !== null) await app.register(fastifyStatic, { root: join(deps.webRoot, 'assets'), prefix: '/assets/' });
}
