import { z } from 'zod';
import { MODEL_ID_PATTERN } from '@orch/core/enums';
import type { SettingKey } from '@orch/core/enums';

const uniqueModels = z
  .array(z.string().regex(MODEL_ID_PATTERN))
  .refine((models) => new Set(models).size === models.length, { message: 'duplicate models' });

const schemas: Record<SettingKey, z.ZodTypeAny> = {
  disallowed_models: uniqueModels,
  global_max_parallel: z.number().int().min(1).max(32),
  pause_run_on_limit: z.boolean(),
  park_threshold: z.number().min(0).max(1),
  run_budget_base: z.number().int().min(0),
  run_budget_per_task: z.number().int().min(0),
  memory_last_n: z.number().int().min(1).max(200),
  retention_days: z.number().int().min(1),
  fast_test: z.union([z.null(), z.array(z.string()).min(1)]),
  git_user_name: z.string().min(1),
  git_user_email: z.string().min(3),
};

export function parseSettingValue(
  key: SettingKey,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; message: string } {
  const result = schemas[key].safeParse(value);
  if (result.success) {
    return { ok: true, value: result.data };
  }
  return { ok: false, message: 'invalid value for setting ' + key };
}
