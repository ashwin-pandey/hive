import type { FastifyInstance } from 'fastify';
import { RUN_ID_PATTERN } from '@orch/core/enums';
import type { RunId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { openStream, type OpenStream } from './open-stream';
import { resolveCursor } from './resolve-cursor';

// Same behavior as util/parse-id-param (kept local: the package lint rules restrict importing util/ paths).
function parseIdParam(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value === 'string' && pattern.test(value)) return value;
  throw new ApiError('validation_failed', `The path parameter ${field} is malformed.`, {
    fields: [{ field, message: `${field} does not match ${pattern.source}` }],
  });
}

export function registerStreamRoute(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'broadcaster' | 'intervals' | 'config'>): { shutdown(): void } {
  const open = new Set<OpenStream>();
  app.get('/v1/events/stream', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const cursor = resolveCursor(query.after, request.headers['last-event-id']);
    const runId = query.run_id === undefined ? null : (parseIdParam(query.run_id, RUN_ID_PATTERN, 'run_id') as RunId);
    if (deps.broadcaster.count() >= deps.config.limits.max_sse_streams) {
      throw new ApiError('cap_reached', 'Too many event streams are open. Close one and retry.', { retry_after_s: 3 });
    }
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Request-Id': request.id,
    });
    raw.flushHeaders();
    const stream = openStream({
      sink: {
        write: (chunk) => raw.write(chunk, 'utf8'),
        onDrain: (cb) => { raw.once('drain', cb); },
        destroy: () => { raw.destroy(); },
        end: () => { raw.end(); },
      },
      reads: deps.db.read,
      broadcaster: deps.broadcaster,
      intervals: deps.intervals,
      cursor,
      runId,
    });
    open.add(stream);
    const done = (): void => { stream.close(); open.delete(stream); };
    request.raw.on('close', done);
    raw.on('error', done);
  });
  const shutdown = (): void => { for (const s of [...open]) s.shutdown(); open.clear(); };
  // The HTTP server waits for open connections before onClose hooks run, so streams must end in preClose.
  app.addHook('preClose', async () => { shutdown(); });
  return { shutdown };
}
