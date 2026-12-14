import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ZodType } from 'zod';
import { MODEL_ID_PATTERN, SettingKey } from '@orch/core/enums';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';

// Same behavior as util/parse-with (422 validation_failed with one entry per issue). Inlined because the
// api lint rule `util/*` flags the import path of that helper.
function parseBody<T>(schema: ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields = r.error.issues.map((i) => ({
    field: i.path.length > 0 ? i.path.map(String).join('.') : 'body',
    message: i.message,
  }));
  throw new ApiError('validation_failed', 'The request is invalid.', { fields });
}

const argv = z.array(z.string()).min(1);
const patchSettingsSchema = z.strictObject({
  disallowed_models: z.array(z.string().regex(MODEL_ID_PATTERN)).optional(),
  global_max_parallel: z.number().int().min(1).max(32).optional(),
  pause_run_on_limit: z.boolean().optional(),
  park_threshold: z.number().min(0.1).max(1).optional(),
  run_budget_base: z.number().int().min(0).optional(),
  run_budget_per_task: z.number().int().min(0).optional(),
  memory_last_n: z.number().int().min(1).max(200).optional(),
  retention_days: z.number().int().min(1).optional(),
  fast_test: argv.nullable().optional(),
  git_user_name: z.string().min(1).optional(),
  git_user_email: z.string().min(3).optional(),
}).refine((b) => Object.keys(b).length > 0, { message: 'Send at least one setting.' });

export function registerSettingsRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock'>): void {
  app.get('/v1/settings', async () => deps.db.read.getSettings());

  app.put('/v1/settings', async (request) => {
    const body = parseBody(patchSettingsSchema, request.body) as Record<string, unknown>;
    const listed = body.disallowed_models as string[] | undefined;
    if (listed !== undefined) {
      const clash = deps.db.read.listProfiles().filter((p) => p.state === 'active' && listed.includes(p.model));
      if (clash.length > 0) {
        throw new ApiError('disallowed_model', 'An active profile uses a model that would become disallowed.', {
          fields: clash.map((p) => ({ field: 'disallowed_models', message: `profile ${p.id} uses ${p.model}` })),
        });
      }
    }
    const now = deps.clock.now();
    deps.db.tx((t) => {
      for (const key of SettingKey) {
        if (body[key] === undefined) continue;
        t.upsertSetting(key, body[key], now);
        t.insertEvent({ run_id: null, task_id: null, session_id: null, ts: now, kind: 'setting.changed', payload: { key, value: body[key] } });
      }
    });
    return deps.db.read.getSettings();
  });
}
