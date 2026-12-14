import { useState } from 'react';
import type { ReactElement } from 'react';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import type { PatchSettingsRequest, Settings } from '../api/types';
import { useStore } from '../state/use-store';

const MAX_PARALLEL_ERROR = 'Enter a whole number from 1 to 32';

export function SettingsPanel(props: { settings: Settings }): ReactElement {
  const { settings } = props;
  const api = useApi();
  const { state, dispatch } = useStore();
  const [parallelText, setParallelText] = useState(String(settings.global_max_parallel));
  const [error, setError] = useState<string | null>(null);

  async function save(body: PatchSettingsRequest): Promise<void> {
    try {
      const result = await api.putSettings(body);
      dispatch({ type: 'snapshot', patch: { settings: result }, startedAtEventId: state.lastEventId });
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function saveMaxParallel(): void {
    const trimmed = parallelText.trim();
    const n = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
    if (!Number.isInteger(n) || n < 1 || n > 32) {
      setError(MAX_PARALLEL_ERROR);
      return;
    }
    if (n === settings.global_max_parallel) return;
    void save({ global_max_parallel: n });
  }

  return (
    <section className="card stack" style={{ gap: 12 }} data-testid="settings-panel">
      <h2>Limits and parallelism</h2>
      <label htmlFor="setting-global-max-parallel">Global max parallel sessions</label>
      <input
        id="setting-global-max-parallel"
        data-testid="setting-global-max-parallel"
        type="number"
        min={1}
        max={32}
        step={1}
        value={parallelText}
        onChange={(e) => setParallelText(e.target.value)}
        onBlur={() => saveMaxParallel()}
      />

      <label style={{ display: 'flex', gap: 6, alignItems: 'center', color: 'var(--ink)', fontSize: 13 }}>
        <input
          id="setting-pause-on-limit"
          data-testid="setting-pause-on-limit"
          type="checkbox"
          checked={settings.pause_run_on_limit}
          onChange={(e) => void save({ pause_run_on_limit: e.target.checked })}
        />{' '}
        Pause the run when a usage limit is hit
      </label>

      {error !== null ? (
        <p role="alert" data-testid="settings-error">{error}</p>
      ) : null}
    </section>
  );
}
