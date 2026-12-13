import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS } from '../src/setting-defaults';
import { parseSettingValue } from '../src/parse-setting-value';
import { SettingKey } from '@orch/core/enums';

const cfg = JSON.parse(readFileSync(new URL('../../core/src/config.defaults.json', import.meta.url), 'utf8'));

describe('SETTING_DEFAULTS', () => {
  it('holds the documented default values', () => {
    expect(SETTING_DEFAULTS).toEqual({
      disallowed_models: [], global_max_parallel: 4, pause_run_on_limit: false, park_threshold: 0.9, run_budget_base: 10,
      run_budget_per_task: 3, memory_last_n: 20, retention_days: 30, fast_test: null, git_user_name: 'orchestrator',
      git_user_email: 'orchestrator@localhost',
    });
  });

  it('matches config.defaults.json key by key', () => {
    expect(SETTING_DEFAULTS.disallowed_models).toEqual(cfg.models.disallowed);
    expect(SETTING_DEFAULTS.global_max_parallel).toBe(cfg.scheduler.global_max_parallel);
    expect(SETTING_DEFAULTS.pause_run_on_limit).toBe(cfg.scheduler.pause_run_on_limit);
    expect(SETTING_DEFAULTS.park_threshold).toBe(cfg.scheduler.park_threshold);
    expect(SETTING_DEFAULTS.run_budget_base).toBe(cfg.budget.base);
    expect(SETTING_DEFAULTS.run_budget_per_task).toBe(cfg.budget.per_task);
    expect(SETTING_DEFAULTS.memory_last_n).toBe(cfg.memory.last_n);
    expect(SETTING_DEFAULTS.retention_days).toBe(cfg.retention.log_days);
    expect(SETTING_DEFAULTS.fast_test).toBe(cfg.merge.fast_test);
    expect(SETTING_DEFAULTS.git_user_name).toBe(cfg.git.user_name);
    expect(SETTING_DEFAULTS.git_user_email).toBe(cfg.git.user_email);
  });

  it('has a key for every setting key and every default passes parseSettingValue', () => {
    expect(Object.keys(SETTING_DEFAULTS).sort()).toEqual([...SettingKey].sort());
    for (const key of SettingKey) expect(parseSettingValue(key, SETTING_DEFAULTS[key]).ok).toBe(true);
  });
});
