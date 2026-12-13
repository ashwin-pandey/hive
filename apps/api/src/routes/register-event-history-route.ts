import type { FastifyInstance } from 'fastify';
import { RUN_ID_PATTERN } from '@orch/core/enums';
import type { RunId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { toApiEvent } from '../views/record-views';

// Same behavior as util/parse-page parsePage and util/parse-id-param parseIdParam, inlined: the lint rule for `util/*` imports blocks those paths from routes (see register-task-read-routes.ts).
function readInt(raw: unknown): number | null {
  return typeof raw === 'string' && /^[0-9]+$/.test(raw) ? Number(raw) : null;
}

function parseLimit(raw: unknown): number {
  const n = readInt(raw);
  if (n === null || n < 1 || n > 500) {
    throw new ApiError('validation_failed', 'Invalid paging parameters.', {
      fields: [{ field: 'limit', message: 'limit must be an integer from 1 to 500' }],
    });
  }
  return n;
}

function parseRunId(value: unknown): RunId {
  if (typeof value === 'string' && RUN_ID_PATTERN.test(value)) return value as RunId;
  throw new ApiError('validation_failed', 'The query parameter run_id is malformed.', {
    fields: [{ field: 'run_id', message: `run_id does not match ${RUN_ID_PATTERN.source}` }],
  });
}

export function registerEventHistoryRoute(app: FastifyInstance, deps: Pick<ApiDeps, 'db'>): void {
  app.get('/v1/events', async (request) => {
    const query = request.query as Record<string, unknown>;
    const limit = query.limit === undefined ? 100 : parseLimit(query.limit);
    let after = 0;
    if (query.after !== undefined) {
      if (typeof query.after !== 'string' || !/^[0-9]+$/.test(query.after)) {
        throw new ApiError('validation_failed', 'after must be an integer of 0 or more.', {
          fields: [{ field: 'after', message: 'after must be an integer of 0 or more' }],
        });
      }
      after = Number(query.after);
    }
    const runId = query.run_id === undefined ? undefined : parseRunId(query.run_id);
    const rows = deps.db.read.listEventsAfter({ after, limit, ...(runId === undefined ? {} : { run_id: runId }) });
    return { items: rows.map(toApiEvent), newest_id: deps.db.read.newestEventId() };
  });
}
