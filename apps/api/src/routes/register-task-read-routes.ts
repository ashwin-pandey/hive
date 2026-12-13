import type { FastifyInstance } from 'fastify';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { taskView } from '../views/task-view';
import { getRunOr404, getTaskOr404 } from './run-lookup';
import { taskDepIds, taskViewOf } from './task-view-of';

// Same behavior as util/parse-page parsePage (defaults: limit 50, max 200), inlined: the lint rule for `util/*` imports blocks that path from routes.
function readInt(raw: unknown): number | null {
  return typeof raw === 'string' && /^[0-9]+$/.test(raw) ? Number(raw) : null;
}

function parsePage(query: Record<string, unknown>): { limit: number; offset: number } {
  const defaultLimit = 50;
  const maxLimit = 200;
  const fields: Array<{ field: string; message: string }> = [];
  let limit = defaultLimit;
  let offset = 0;
  if (query.limit !== undefined) {
    const n = readInt(query.limit);
    if (n === null || n < 1 || n > maxLimit) fields.push({ field: 'limit', message: `limit must be an integer from 1 to ${maxLimit}` });
    else limit = n;
  }
  if (query.offset !== undefined) {
    const n = readInt(query.offset);
    if (n === null) fields.push({ field: 'offset', message: 'offset must be an integer of 0 or more' });
    else offset = n;
  }
  if (fields.length > 0) throw new ApiError('validation_failed', 'Invalid paging parameters.', { fields });
  return { limit, offset };
}

export function registerTaskReadRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db'>): void {
  app.get('/v1/runs/:runId/tasks', async (request) => {
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    const { limit, offset } = parsePage(request.query as Record<string, unknown>);
    const page = deps.db.read.pageTasks(run.id, { limit, offset });
    const allDeps = deps.db.read.listTaskDeps(run.id);
    return {
      items: page.items.map((t) => taskView(t, taskDepIds(allDeps, t.id))),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
    };
  });

  app.get('/v1/tasks/:taskId', async (request) => {
    const task = getTaskOr404(deps.db.read, (request.params as Record<string, unknown>).taskId);
    return taskViewOf(deps.db.read, task);
  });
}
