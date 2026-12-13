import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiError } from '../errors/api-error';

const LAUNCH_NEEDED_HTML = '<!doctype html><html><head><meta charset="utf-8"><title>Launch link needed</title></head>'
  + '<body><h1>Launch link needed</h1><p>Open the launch URL printed by the orchestrator service in your terminal.</p></body></html>';

/** Sends the static HTML 401 page for a browser request to a non-/v1 path; otherwise throws ApiError unauthorized. */
export function rejectUnauthorized(request: FastifyRequest, reply: FastifyReply): FastifyReply {
  const path = request.url.split('?')[0] ?? '';
  const isApi = path === '/v1' || path.startsWith('/v1/');
  if (!isApi && String(request.headers.accept ?? '').includes('text/html')) {
    return reply.code(401).type('text/html; charset=utf-8').send(LAUNCH_NEEDED_HTML);
  }
  throw new ApiError('unauthorized', 'The orch_token cookie or X-Orch-Token header is missing or wrong.');
}
