import { useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { errorDetail } from '../api/api-error';
import { useApi } from '../api/use-api';
import type { Account, Provider } from '../api/types';
import { parseCommand } from '../lib/command';
import { PROVIDERS, PROVIDER_ORDER, loginCommand } from '../lib/providers';

const MAX_SESSIONS_ERROR = 'Max sessions must be a whole number of 1 or more';

export function AccountForm(props: { onCreated: (account: Account) => void }): ReactElement {
  const api = useApi();
  const [label, setLabel] = useState('');
  const [provider, setProvider] = useState<Provider>('claude_code');
  const [maxText, setMaxText] = useState('');
  const [commandText, setCommandText] = useState('');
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
    const cmd = PROVIDERS[provider].defaultCommand !== null ? parseCommand(commandText) : { value: null, error: null };
    if (cmd.error !== null) {
      setError(cmd.error);
      return;
    }
    try {
      const account = await api.createAccount({
        provider,
        label,
        ...(cmd.value !== null ? { command: cmd.value } : {}),
        ...(max !== null ? { max_sessions_per_5h: max } : {}),
      });
      props.onCreated(account);
      setLabel('');
      setMaxText('');
      setCommandText('');
      setError(null);
      setCreated(account);
    } catch (err) {
      setError(errorDetail(err));
    }
  }

  const info = PROVIDERS[provider];
  const steps = info.steps;

  return (
    <form className="stack" style={{ gap: 0 }} data-testid="account-form" onSubmit={(e) => void submit(e)}>
      <div className="row wrapf" style={{ gap: 6 }} role="group" aria-label="Provider">
        {PROVIDER_ORDER.map((p) => (
          <button
            key={p}
            type="button"
            className="pill"
            aria-pressed={provider === p}
            data-testid={'account-provider-' + p}
            onClick={() => setProvider(p)}
          >
            {PROVIDERS[p].pill}
          </button>
        ))}
      </div>
      <div className="dsec">
        <b>{info.heading}</b>
        <ol style={{ paddingLeft: 18, fontSize: 13, margin: '6px 0 0' }}>
          {steps.map((t) => (
            <li key={t} style={{ marginBottom: 4 }}>{t}</li>
          ))}
        </ol>
      </div>
      <label htmlFor="account-label">Label</label>
      <input
        id="account-label"
        data-testid="account-label"
        type="text"
        required
        placeholder="e.g. Claude C"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />
      <label htmlFor="account-max-sessions" style={{ marginTop: 10 }}>Max sessions per 5 hours (optional)</label>
      <input
        id="account-max-sessions"
        data-testid="account-max-sessions"
        type="number"
        value={maxText}
        onChange={(e) => setMaxText(e.target.value)}
      />
      {info.defaultCommand !== null ? (
        <>
          <label htmlFor="account-command" style={{ marginTop: 10 }}>{info.commandLabel} (optional)</label>
          <input
            id="account-command"
            className="m"
            data-testid="account-command"
            type="text"
            placeholder={info.defaultCommand}
            autoComplete="off"
            spellCheck={false}
            value={commandText}
            onChange={(e) => setCommandText(e.target.value)}
          />
          <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Leave empty to use the default <code>{info.defaultCommand}</code>. Set it when this login uses another
            executable, for example <code>{info.defaultCommand}-work</code>. It can be a name on your PATH, an absolute
            path, or a plain shell alias. Hive reads an alias from your shell once and runs the program it stands for,
            so an alias such as <code>VAR=value {info.defaultCommand}</code> keeps using that login. An alias that
            chains commands or needs a shell is refused when you save.
          </p>
        </>
      ) : null}
      <div className="row" style={{ marginTop: 12 }}>
        <button type="submit" className="btn btn-blue" data-testid="account-submit">Add account</button>
      </div>
      {error !== null ? <p role="alert" data-testid="account-form-error" style={{ marginTop: 8 }}>{error}</p> : null}
      {created !== null && loginCommand(created) !== null ? (
        <p data-testid="account-login-hint" style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: 'var(--leaf-soft)', fontSize: 13 }}>
          Run <code className="mono">{loginCommand(created)}</code> once and log in
        </p>
      ) : null}
    </form>
  );
}
