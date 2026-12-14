import { describe, expect, it } from 'vitest';
import type { SettingKey } from '@orch/core/enums';
import { parseSettingValue } from '../src/parse-setting-value';

const good: Array<[SettingKey, unknown]> = [
  ['disallowed_models', []], ['disallowed_models', ['opus']], ['disallowed_models', ['opus', 'sonnet']],
  ['global_max_parallel', 1], ['global_max_parallel', 32],
  ['pause_run_on_limit', true], ['pause_run_on_limit', false],
  ['park_threshold', 0], ['park_threshold', 0.9], ['park_threshold', 1],
  ['run_budget_base', 0], ['run_budget_base', 10], ['run_budget_per_task', 0], ['run_budget_per_task', 3],
  ['memory_last_n', 1], ['memory_last_n', 200], ['retention_days', 1], ['retention_days', 30],
  ['fast_test', null], ['fast_test', ['pnpm', 'test']],
  ['git_user_name', 'orchestrator'], ['git_user_email', 'a@b'],
];

const bad: Array<[SettingKey, unknown]> = [
  ['disallowed_models', ['bad model!']], ['disallowed_models', ['opus', 'opus']], ['disallowed_models', 'opus'],
  ['global_max_parallel', 0], ['global_max_parallel', 33], ['global_max_parallel', 2.5], ['global_max_parallel', '4'],
  ['pause_run_on_limit', 1], ['pause_run_on_limit', 'true'],
  ['park_threshold', -0.1], ['park_threshold', 1.1], ['park_threshold', '0.9'], ['park_threshold', Number.NaN],
  ['run_budget_base', -1], ['run_budget_base', 1.5], ['run_budget_per_task', -1],
  ['memory_last_n', 0], ['memory_last_n', 201], ['retention_days', 0], ['retention_days', 1.5],
  ['fast_test', []], ['fast_test', [1]], ['fast_test', 'pnpm test'], ['fast_test', undefined],
  ['git_user_name', ''], ['git_user_name', 5], ['git_user_email', 'ab'], ['git_user_email', null],
];

describe('parseSettingValue', () => {
  it.each(good)('accepts %s = %j and returns it unchanged', (key, value) => {
    expect(parseSettingValue(key, value)).toEqual({ ok: true, value });
  });

  it.each(bad)('rejects %s = %j with "invalid value for setting <key>"', (key, value) => {
    expect(parseSettingValue(key, value)).toEqual({ ok: false, message: `invalid value for setting ${key}` });
  });
});
