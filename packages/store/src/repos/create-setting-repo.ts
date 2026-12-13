import type Database from 'better-sqlite3';
import type { Reads, Tx } from '@orch/core/ports';
import type { EpochMs, SettingValues } from '@orch/core/types';
import type { SettingKey as SettingKeyType } from '@orch/core/enums';
import { SettingKey } from '@orch/core/enums';
import { parseSettingValue } from '../parse-setting-value';
import { SETTING_DEFAULTS } from '../setting-defaults';

export type SettingRepo = Pick<Reads, 'getSettings'> & Pick<Tx, 'upsertSetting'>;

function isSettingKey(key: string): key is SettingKeyType {
  return (SettingKey as readonly string[]).includes(key);
}

export function createSettingRepo(raw: Database.Database): SettingRepo {
  const selectAll = raw.prepare('SELECT key, value FROM setting');
  const upsert = raw.prepare(
    'INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  );

  return {
    getSettings(): SettingValues {
      const result: SettingValues = structuredClone(SETTING_DEFAULTS);
      const rows = selectAll.all() as Array<{ key: string; value: string }>;
      for (const row of rows) {
        if (!isSettingKey(row.key)) continue;
        let parsed: unknown;
        try {
          parsed = JSON.parse(row.value);
        } catch {
          continue;
        }
        const checked = parseSettingValue(row.key, parsed);
        if (checked.ok) {
          Object.assign(result, { [row.key]: checked.value });
        }
      }
      return result;
    },

    upsertSetting(key: SettingKeyType, value: unknown, now: EpochMs): void {
      const checked = parseSettingValue(key, value);
      if (!checked.ok) {
        throw new Error(checked.message);
      }
      upsert.run(key, JSON.stringify(checked.value), now);
    },
  };
}
