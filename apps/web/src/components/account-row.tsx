import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type { Account, AccountState, Profile } from '../api/types';
import { errorDetail, errorMessage, isApiError } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { formatClock, percent } from '../lib/format';
import { usageTone } from '../lib/usage-tone';
import { windowColor } from '../lib/capacity';
import { ConfirmDialog } from './confirm-dialog';
import { StatusBadge } from './status-badge';
import type { Tone } from '../lib/tone';
import { parseCommand } from '../lib/command';
import { PROVIDERS } from '../lib/providers';

const STATE_BADGE: Record<AccountState, { tone: Tone; label: string }> = {
  connected: { tone: 'leaf', label: 'Connected' },
  disconnected: { tone: 'sun', label: 'Disconnected' },
  disabled: { tone: 'muted', label: 'Disabled' },
};

const ROLE_LABEL = { planner: 'Planner', builder: 'Builder', qa: 'QA' } as const;

function Window(props: { label: string; used: number | null; resetsAt: string | null }): ReactElement {
  const used = props.used;
  return (
    <div>
      <div className="row">
        <span style={{ fontSize: 13 }}>{props.label}</span>
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>
          {used === null ? 'Usage unknown' : `${percent(used)}%`}
          {props.resetsAt !== null ? ` · resets ${formatClock(props.resetsAt)}` : ''}
        </span>
      </div>
      <div className="bar" style={{ marginTop: 4 }}>
        <div className="bar-fill" style={{ width: percent(used ?? 0) + '%', background: windowColor(used ?? 0) }} />
      </div>
    </div>
  );
}

export function AccountRow(props: {
  account: Account;
  nowMs: number;
  profiles?: Profile[];
  openSessions?: number;
  open?: boolean;
  onToggleOpen?: () => void;
  children?: ReactNode;
}): ReactElement {
  const { account, nowMs } = props;
  const id = account.id;
  const api = useApi();
  const { state, dispatch } = useStore();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localOpen, setLocalOpen] = useState(false);
  const [commandText, setCommandText] = useState(account.command ?? '');
  const [commandError, setCommandError] = useState<string | null>(null);
  const [capText, setCapText] = useState(account.max_sessions_per_5h === null ? '' : String(account.max_sessions_per_5h));

  const open = props.open ?? localOpen;
  const toggleOpen = props.onToggleOpen ?? ((): void => setLocalOpen((v) => !v));
  const profiles = props.profiles ?? [];
  const cap = profiles.filter((p) => p.state === 'active').reduce((sum, p) => sum + p.max_parallel, 0);

  const badge = STATE_BADGE[account.state];
  const utilization = account.five_hour_utilization;
  const showLimit = account.limit_until !== null && Date.parse(account.limit_until) > nowMs;
  const dot = account.state === 'connected' ? (showLimit ? '#F2A500' : '#2BA84A') : '#8E8B7E';

  async function toggle(): Promise<void> {
    const nextState: AccountState = account.state === 'connected' ? 'disabled' : 'connected';
    setError(null);
    try {
      const updated = await api.patchAccount(id, { state: nextState });
      dispatch({
        type: 'snapshot',
        patch: { accounts: { [id]: updated } },
        startedAtEventId: state.lastEventId,
      });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function saveCap(): Promise<void> {
    const t = capText.trim();
    const n = t === '' ? null : Math.floor(Number(t));
    if (n !== null && (!Number.isFinite(n) || n < 1)) {
      setError('Sessions per 5 hours must be 1 or more, or empty for no cap');
      return;
    }
    if (n === account.max_sessions_per_5h) return;
    setError(null);
    try {
      const updated = await api.patchAccount(id, { max_sessions_per_5h: n });
      dispatch({ type: 'snapshot', patch: { accounts: { [id]: updated } }, startedAtEventId: state.lastEventId });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function saveCommand(): Promise<void> {
    const parsed = parseCommand(commandText);
    if (parsed.error !== null) {
      setCommandError(parsed.error);
      return;
    }
    setCommandError(null);
    try {
      const updated = await api.patchAccount(id, { command: parsed.value });
      dispatch({ type: 'snapshot', patch: { accounts: { [id]: updated } }, startedAtEventId: state.lastEventId });
    } catch (e) {
      setCommandError(errorDetail(e));
    }
  }

  async function confirmDelete(): Promise<void> {
    setConfirmOpen(false);
    setError(null);
    try {
      await api.deleteAccount(id);
    } catch (e) {
      if (isApiError(e) && e.status === 409) setError('Remove its profiles first');
      else setError(errorMessage(e));
    }
  }

  return (
    <section className="card agent-card" data-testid={'account-row-' + id}>
      <button
        type="button"
        className="acct-h"
        aria-expanded={open}
        data-testid={'account-edit-' + id}
        onClick={toggleOpen}
      >
        <i className="dot" style={{ background: dot, width: 10, height: 10 }} />
        <span>
          <b data-testid={'account-label-' + id}>{account.label}</b> <StatusBadge {...badge} />
          <br />
          <span className="muted" style={{ fontSize: 12 }}>
            {PROVIDERS[account.provider].method}
            {account.command !== null && account.command !== undefined ? (
              <span className="mono" data-testid={'account-command-' + id}> · {account.command}</span>
            ) : null}
          </span>
        </span>
        <span style={{ fontSize: 12.5 }}>
          {profiles.length === 0 ? (
            <span className="muted">No profiles yet</span>
          ) : (
            profiles.map((p) => (
              <span key={p.id} style={{ display: 'block' }}>
                {p.model} · {p.roles.map((r) => ROLE_LABEL[r]).join(' + ') || 'no role'}
              </span>
            ))
          )}
        </span>
        <span>
          {utilization === null ? (
            <span className="muted" style={{ fontSize: 12 }} data-testid={'account-usage-' + id}>Usage unknown</span>
          ) : (
            <>
              <span className="muted" style={{ fontSize: 12 }} data-testid={'account-usage-' + id}>
                {`5-hour window ${percent(utilization)}%`}
              </span>
              <span
                className="bar"
                style={{ display: 'block' }}
                role="progressbar"
                aria-valuenow={percent(utilization)}
                aria-valuemin={0}
                aria-valuemax={100}
                data-tone={usageTone(utilization)}
                data-testid={'account-usage-bar-' + id}
              >
                <span className="bar-fill" style={{ display: 'block', width: percent(utilization) + '%', background: windowColor(utilization) }} />
              </span>
            </>
          )}
          {showLimit && account.limit_until !== null ? (
            <span className="chip" style={{ marginTop: 4 }} data-testid={'account-limit-' + id}>
              {`Limit until ${formatClock(account.limit_until)}`}
            </span>
          ) : null}
        </span>
        <span className="mono" style={{ fontSize: 12 }}>
          {props.openSessions ?? 0}/{cap} sessions
        </span>
        <span className="btn btn-secondary sm" aria-hidden="true">{open ? 'Done' : 'Edit'}</span>
      </button>

      {open ? (
        <div className="acct-body">
          <div className="two" style={{ marginBottom: 12 }}>
            <Window label="5-hour window" used={account.five_hour_utilization} resetsAt={account.five_hour_resets_at} />
            <Window label="Weekly" used={account.seven_day_utilization} resetsAt={account.seven_day_resets_at} />
          </div>
          <div className="row wrapf" style={{ marginBottom: 12, gap: 12 }}>
            <label htmlFor={'account-cap-' + id} style={{ margin: 0, color: 'var(--ink)', fontSize: 14, fontWeight: 400 }}>Sessions per 5 hours</label>
            <input
              id={'account-cap-' + id}
              className="m"
              style={{ width: 96 }}
              data-testid={'account-cap-' + id}
              type="number"
              min={1}
              placeholder="No cap"
              value={capText}
              onChange={(e) => setCapText(e.target.value)}
              onBlur={() => void saveCap()}
              onKeyDown={(e) => { if (e.key === 'Enter') void saveCap(); }}
            />
            <span className="sp" />
            <button type="button" className="btn btn-secondary sm" data-testid={'account-toggle-' + id} onClick={() => void toggle()}>
              {account.state === 'connected' ? 'Disable' : 'Enable'}
            </button>
            <button
              type="button"
              className="btn btn-destructive sm"
              data-testid={'account-delete-' + id}
              onClick={() => setConfirmOpen(true)}
            >
              Remove account
            </button>
          </div>
          {PROVIDERS[account.provider].defaultCommand !== null ? (
            <div className="cmd-row" style={{ marginBottom: 12 }}>
              <label htmlFor={'account-command-input-' + id} style={{ margin: 0, color: 'var(--ink)', fontSize: 14, fontWeight: 400 }}>{PROVIDERS[account.provider].commandLabel}</label>
              <input
                id={'account-command-input-' + id}
                className="m"
                data-testid={'account-command-input-' + id}
                type="text"
                placeholder={`${PROVIDERS[account.provider].defaultCommand ?? ''} (default)`}
                autoComplete="off"
                spellCheck={false}
                value={commandText}
                onChange={(e) => setCommandText(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary sm"
                data-testid={'account-command-save-' + id}
                disabled={commandText.trim() === (account.command ?? '')}
                onClick={() => void saveCommand()}
              >
                Save
              </button>
              <p className="muted" style={{ fontSize: 12, margin: 0, gridColumn: '2 / -1' }}>
                Optional. A name on your PATH or an absolute path. Applies to sessions started from now on.
              </p>
              {commandError !== null ? (
                <p role="alert" data-testid={'account-command-error-' + id} style={{ gridColumn: '2 / -1', margin: 0 }}>{commandError}</p>
              ) : null}
            </div>
          ) : null}
          <p className="muted mono" style={{ fontSize: 11.5, margin: '0 0 12px' }} title="Login folder">{account.config_dir}</p>
          {props.children}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        testid="confirm-delete-account"
        title="Delete this account?"
        body="Its login folder is kept on disk."
        confirmLabel="Delete account"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmOpen(false)}
      />

      {error !== null ? (
        <p role="alert" data-testid={'account-error-' + id}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
