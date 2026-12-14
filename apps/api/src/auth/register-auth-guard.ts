import type { FastifyInstance } from 'fastify';
import { ApiError } from '../errors/api-error';
import { isAllowedHost, isAllowedOrigin } from './host-origin';
import { readCookie } from './read-cookie';
import { rejectUnauthorized } from './reject-unauthorized';
import { tokenMatches } from './token';

export function registerAuthGuard(app: FastifyInstance, opts: { token: string; getPort(): number; tokenRequired?: boolean }): void {
  app.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host;
    if (host === undefined || !isAllowedHost(host, opts.getPort())) {
      throw new ApiError('forbidden_origin', 'The Host header is not allowed.');
    }
    if (!isAllowedOrigin(request.headers.origin, host)) {
      throw new ApiError('forbidden_origin', 'The Origin header is not allowed.');
    }
    if (opts.tokenRequired === false) return;
    const path = request.url.split('?')[0] ?? '';
    const launchToken = (request.query as Record<string, unknown> | undefined)?.t;
    if (request.method === 'GET' && (path === '/v1/health' || (path === '/' && launchToken !== undefined))) return;
    if (
      tokenMatches(readCookie(request.headers.cookie, 'orch_token'), opts.token) ||
      tokenMatches(request.headers['x-orch-token'], opts.token)
    ) {
      return;
    }
    return rejectUnauthorized(request, reply);
  });
}
