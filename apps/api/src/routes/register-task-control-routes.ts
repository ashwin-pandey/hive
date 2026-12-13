import type { FastifyInstance } from 'fastify';
import { z, type ZodType } from 'zod';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { getTaskOr404 } from './run-lookup';
import { taskViewOf } from './task-view-of';
import { throwControlFailure } from './throw-control-failure';

// Same behavior as util/parse-with (kept local: the package lint rules restrict importing util/ from routes/).
function parseWith<T>(schema: ZodType<T>, value: unknown, emptyPathField = 'body'): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields = r.error.issues.map((i) => ({
    field: i.path.length > 0 ? i.path.map(String).join('.') : emptyPathField,
    message: i.message,
  }));
  throw new ApiError('validation_failed', 'The request is invalid.', { fields });
}

const retrySchema = z.strictObject({ guidance: z.string().min(1).max(4000).nullable().optional() });

export function registerTaskControlRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'engine'>): void {
  app.post('/v1/tasks/:taskId/retry', async (request) => {
    const body = parseWith(retrySchema, request.body ?? {});
    const task = getTaskOr404(deps.db.read, (request.params as Record<string, unknown>).taskId);
    const result = await deps.engine.retryTask(task.id, body.guidance ?? null);
    if (!result.ok) throwControlFailure(result, task.state);
    return taskViewOf(deps.db.read, getTaskOr404(deps.db.read, task.id));
  });
  app.post('/v1/tasks/:taskId/skip', async (request) => {
    const task = getTaskOr404(deps.db.read, (request.params as Record<string, unknown>).taskId);
    const result = await deps.engine.skipTask(task.id);
    if (!result.ok) throwControlFailure(result, task.state);
    return taskViewOf(deps.db.read, getTaskOr404(deps.db.read, task.id));
  });
}
