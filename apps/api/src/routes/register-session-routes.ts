import type { FastifyInstance } from 'fastify';
import { SESSION_ID_PATTERN, TASK_ID_PATTERN } from '@orch/core/enums';
import type { SessionId, TaskId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { toApiSession } from '../views/record-views';
import { getRunOr404 } from './run-lookup';

// Same behavior as util/parse-id-param (kept local: the package lint rules restrict importing util/ from routes/).
function parseIdParam(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value === 'string' && pattern.test(value)) return value;
  throw new ApiError('validation_failed', `The path parameter ${field} is malformed.`, {
    fields: [{ field, message: `${field} does not match ${pattern.source}` }],
  });
}

// Same behavior as util/parse-page with its defaults (limit 50, max 200, offset 0); kept local for the same lint reason.
function parsePage(query: Record<string, unknown>): { limit: number; offset: number } {
  const maxLimit = 200;
  const fields: Array<{ field: string; message: string }> = [];
  let limit = 50;
  let offset = 0;
  if (query.limit !== undefined) {
    const n = typeof query.limit === 'string' && /^[0-9]+$/.test(query.limit) ? Number(query.limit) : null;
    if (n === null || n < 1 || n > maxLimit) fields.push({ field: 'limit', message: `limit must be an integer from 1 to ${maxLimit}` });
    else limit = n;
  }
  if (query.offset !== undefined) {
    const n = typeof query.offset === 'string' && /^[0-9]+$/.test(query.offset) ? Number(query.offset) : null;
    if (n === null) fields.push({ field: 'offset', message: 'offset must be an integer of 0 or more' });
    else offset = n;
  }
  if (fields.length > 0) throw new ApiError('validation_failed', 'Invalid paging parameters.', { fields });
  return { limit, offset };
}

export function registerSessionRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'engine'>): void {
  app.get('/v1/runs/:runId/sessions', async (request) => {
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    const query = request.query as Record<string, unknown>;
    const { limit, offset } = parsePage(query);
    const taskId = query.task_id === undefined
      ? undefined
      : (parseIdParam(query.task_id, TASK_ID_PATTERN, 'task_id') as TaskId);
    const page = deps.db.read.pageSessions(run.id, { limit, offset, ...(taskId === undefined ? {} : { task_id: taskId }) });
    return { items: page.items.map(toApiSession), total: page.total, limit: page.limit, offset: page.offset };
  });

  app.get('/v1/sessions/:sessionId', async (request) => {
    const id = parseIdParam((request.params as Record<string, unknown>).sessionId, SESSION_ID_PATTERN, 'sessionId') as SessionId;
    const raw = (request.query as Record<string, unknown>).tail_lines;
    let tail = 200;
    if (raw !== undefined) {
      if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw) || Number(raw) < 1 || Number(raw) > 1000) {
        throw new ApiError('validation_failed', 'tail_lines must be an integer from 1 to 1000.', {
          fields: [{ field: 'tail_lines', message: 'tail_lines must be an integer from 1 to 1000' }],
        });
      }
      tail = Number(raw);
    }
    const session = deps.db.read.getSession(id);
    if (session === null) throw new ApiError('not_found', `Session ${id} does not exist.`);
    return { ...toApiSession(session), log_tail: await deps.engine.readSessionLogTail(id, tail) };
  });
}
