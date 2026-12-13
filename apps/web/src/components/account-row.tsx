import { useState } from 'react';
import type { ReactElement } from 'react';
import type { Account, AccountState } from '../api/types';
import { errorMessage, isApiError } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { formatClock, percent } from '../lib/format';
import { usageTone } from '../lib/usage-tone';
import { ConfirmDialog } from './confirm-dialog';
import { StatusBadge } from './status-badge';
import type { Tone } from '../lib/tone';

const STATE_BADGE: Record<AccountState, { tone: Tone; label: string }> = {
  connected: { tone: 'leaf', label: 'Connected' },
  disconnected: { tone: 'sun', label: 'Disconnected' },
  disabled: { tone: 'muted', label: 'Disabled' },
};

export function AccountRow(props: { account: Account; nowMs: number }): ReactElement {
  const { account, nowMs } = props;
  const id = account.id;
  const api = useApi();
  const { state, dispatch } = useStore();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const badge = STATE_BADGE[account.state];
  const utilization = account.five_hour_utilization;
  const showLimit = account.limit_until !== null && Date.parse(account.limit_until) > nowMs;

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
    <section className="card stack" data-testid={'account-row-' + id}>
      <h3 data-testid={'account-label-' + id}>{account.label}</h3>
      <div className="cluster">
        <span>{account.provider}</span>
        <StatusBadge tone={badge.tone} label={badge.label} />
      </div>

      {utilization === null ? (
        <span data-testid={'account-usage-' + id}>Usage unknown</span>
      ) : (
        <>
          <span data-testid={'account-usage-' + id}>{`5-hour window ${percent(utilization)}%`}</span>
          <div
            className="bar"
            role="progressbar"
            aria-valuenow={percent(utilization)}
            aria-valuemin={0}
            aria-valuemax={100}
            data-tone={usageTone(utilization)}
            data-testid={'account-usage-bar-' + id}
          >
            <div className="bar-fill" style={{ width: percent(utilization) + '%' }} />
          </div>
        </>
      )}

      {showLimit && account.limit_until !== null ? (
        <span className="chip" data-testid={'account-limit-' + id}>
          {`Limit until ${formatClock(account.limit_until)}`}
        </span>
      ) : null}

      <div className="cluster">
        <button type="button" data-testid={'account-toggle-' + id} onClick={() => void toggle()}>
          {account.state === 'connected' ? 'Disable' : 'Enable'}
        </button>
        <button
          type="button"
          className="btn btn-destructive"
          data-testid={'account-delete-' + id}
          onClick={() => setConfirmOpen(true)}
        >
          Delete
        </button>
      </div>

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
