import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { errorMessage } from '../api/api-error';
import { useApi } from '../api/use-api';
import type { Account, Provider } from '../api/types';

const MAX_SESSIONS_ERROR = 'Max sessions must be a whole number of 1 or more';

export function AccountForm(props: { onCreated: (account: Account) => void }): ReactElement {
  const api = useApi();
  const [label, setLabel] = useState('');
  const [provider, setProvider] = useState<Provider>('claude_code');
  const [maxText, setMaxText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Account | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    const trimmed = maxText.trim();
    let max: number | null = null;
    if (trimmed !== '') {
      const n = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
      if (!Number.isInteger(n) || n < 1) {
        setError(MAX_SESSIONS_ERROR);
        return;
      }
      max = n;
    }
    try {
      const account = await api.createAccount({
        provider,
        label,
        ...(max !== null ? { max_sessions_per_5h: max } : {}),
      });
      props.onCreated(account);
      setLabel('');
      setMaxText('');
      setError(null);
      setCreated(account);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form className="card stack" data-testid="account-form" onSubmit={(e) => void submit(e)}>
      <label htmlFor="account-label">Label</label>
      <input
        id="account-label"
        data-testid="account-label"
        type="text"
        required
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />

      <label htmlFor="account-provider">Provider</label>
      <select
        id="account-provider"
        data-testid="account-provider"
        value={provider}
        onChange={(e) => setProvider(e.target.value === 'fake' ? 'fake' : 'claude_code')}
      >
        <option value="claude_code">claude_code</option>
        <option value="fake">fake</option>
      </select>

      <label htmlFor="account-max-sessions">Max sessions per 5 hours (optional)</label>
      <input
        id="account-max-sessions"
        data-testid="account-max-sessions"
        type="number"
        value={maxText}
        onChange={(e) => setMaxText(e.target.value)}
      />

      <button type="submit" data-testid="account-submit">Add account</button>

      {error !== null ? (
        <p role="alert" data-testid="account-form-error">{error}</p>
      ) : null}

      {created !== null ? (
        <p data-testid="account-login-hint">
          Run <code className="mono">CLAUDE_CONFIG_DIR={created.config_dir} claude</code> once and log in
        </p>
      ) : null}
    </form>
  );
}
