import { describe, expect, it } from 'vitest';
import { createSettingRepo } from '../../src/repos/create-setting-repo';
import { SETTING_DEFAULTS } from '../../src/setting-defaults';
import { openRaw } from '../helpers/fixtures';

function setup() {
  const raw = openRaw();
  return { raw, repo: createSettingRepo(raw) };
}

describe('createSettingRepo', () => {
  it('getSettings returns the defaults when no row is stored', () => {
    expect(setup().repo.getSettings()).toEqual(SETTING_DEFAULTS);
  });

  it('upsertSetting stores a value that getSettings returns, other keys keep their defaults', () => {
    const { repo } = setup();
    repo.upsertSetting('park_threshold', 0.8, 5000);
    repo.upsertSetting('disallowed_models', ['opus'], 5000);
    repo.upsertSetting('fast_test', ['pnpm', 'test'], 5000);
    repo.upsertSetting('pause_run_on_limit', true, 5000);
    expect(repo.getSettings()).toEqual({ ...SETTING_DEFAULTS, park_threshold: 0.8, disallowed_models: ['opus'], fast_test: ['pnpm', 'test'], pause_run_on_limit: true });
  });

  it('upsertSetting on an existing key overwrites the value and updated_at', () => {
    const { raw, repo } = setup();
    repo.upsertSetting('global_max_parallel', 2, 5000);
    repo.upsertSetting('global_max_parallel', 6, 6000);
    expect(repo.getSettings().global_max_parallel).toBe(6);
    expect(raw.prepare("SELECT value, updated_at FROM setting WHERE key = 'global_max_parallel'").all()).toEqual([{ value: '6', updated_at: 6000 }]);
  });

  it('upsertSetting throws "invalid value for setting <key>" and stores nothing for a bad value', () => {
    const { raw, repo } = setup();
    expect(() => repo.upsertSetting('park_threshold', 2, 5000)).toThrow('invalid value for setting park_threshold');
    expect(() => repo.upsertSetting('disallowed_models', ['bad model!'], 5000)).toThrow('invalid value for setting disallowed_models');
    expect(raw.prepare('SELECT COUNT(*) AS c FROM setting').get()).toEqual({ c: 0 });
  });

  it('getSettings ignores a stored value that fails validation and uses the default', () => {
    const { raw, repo } = setup();
    raw.prepare("INSERT INTO setting (key, value, updated_at) VALUES ('global_max_parallel', '\"many\"', 1)").run();
    raw.prepare("INSERT INTO setting (key, value, updated_at) VALUES ('memory_last_n', '50', 1)").run();
    const s = repo.getSettings();
    expect(s.global_max_parallel).toBe(4);
    expect(s.memory_last_n).toBe(50);
  });

  it('getSettings returns a fresh object each call (mutating it does not change later results)', () => {
    const { repo } = setup();
    const first = repo.getSettings();
    first.disallowed_models.push('opus');
    first.global_max_parallel = 99;
    expect(repo.getSettings()).toEqual(SETTING_DEFAULTS);
    expect(SETTING_DEFAULTS.disallowed_models).toEqual([]);
  });
});
