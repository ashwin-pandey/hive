import type { SettingValues } from '@orch/core/types';

export const SETTING_DEFAULTS: SettingValues = {
  disallowed_models: [],
  global_max_parallel: 4,
  pause_run_on_limit: false,
  park_threshold: 0.9,
  run_budget_base: 10,
  run_budget_per_task: 3,
  memory_last_n: 20,
  retention_days: 30,
  fast_test: null,
  git_user_name: 'orchestrator',
  git_user_email: 'orchestrator@localhost',
};
