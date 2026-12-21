import { useState } from 'react';
import type { ReactElement } from 'react';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import type { PatchSettingsRequest, Settings } from '../api/types';
import { useStore } from '../state/use-store';

const MAX_PARALLEL_ERROR = 'Enter a whole number from 1 to 32';
const GIT_NAME_ERROR = 'Enter the name to commit with';
const GIT_EMAIL_ERROR = 'Enter a valid email address to commit with';

export function SettingsPanel(props: { settings: Settings }): ReactElement {
  const { settings } = props;
  const api = useApi();
  const { state, dispatch } = useStore();
  const [parallelText, setParallelText] = useState(String(settings.global_max_parallel));
  const [gitName, setGitName] = useState(settings.git_user_name);
  const [gitEmail, setGitEmail] = useState(settings.git_user_email);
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

  function saveGitName(): void {
    const name = gitName.trim();
    if (name === '') {
      setError(GIT_NAME_ERROR);
      return;
    }
    setGitName(name);
    if (name === settings.git_user_name) return;
    void save({ git_user_name: name });
  }

  function saveGitEmail(): void {
    const email = gitEmail.trim();
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
      setError(GIT_EMAIL_ERROR);
      return;
    }
    setGitEmail(email);
    if (email === settings.git_user_email) return;
    void save({ git_user_email: email });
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

      <h2>Commit identity</h2>
      <p style={{ margin: 0, color: 'var(--ink)', fontSize: 13 }}>
        The name and email Hive puts on every commit and merge it makes. Applies to the next commit; existing commits keep their author.
      </p>
      <label htmlFor="setting-git-user-name">Git user name</label>
      <input
        id="setting-git-user-name"
        data-testid="setting-git-user-name"
        type="text"
        autoComplete="off"
        value={gitName}
        onChange={(e) => setGitName(e.target.value)}
        onBlur={() => saveGitName()}
      />
      <label htmlFor="setting-git-user-email">Git user email</label>
      <input
        id="setting-git-user-email"
        data-testid="setting-git-user-email"
        type="email"
        autoComplete="off"
        value={gitEmail}
        onChange={(e) => setGitEmail(e.target.value)}
        onBlur={() => saveGitEmail()}
      />

      {error !== null ? (
        <p role="alert" data-testid="settings-error">{error}</p>
      ) : null}
    </section>
  );
}
