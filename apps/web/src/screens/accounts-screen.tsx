import { useState } from 'react';
import type { ReactElement } from 'react';
import type { SnapshotPatch } from '../state/types';
import { useNow } from '../state/use-now';
import { useSnapshotLoad } from '../state/use-snapshot-load';
import { useStore } from '../state/use-store';
import { AccountForm } from '../components/account-form';
import { AccountsList } from '../components/accounts-list';
import { EmptyBlock } from '../components/empty-block';
import { ErrorBlock } from '../components/error-block';
import { LoadingBlock } from '../components/loading-block';
import { RoleCoverage } from '../components/role-coverage';
import { RulesPanel } from '../components/rules-panel';
import { SettingsPanel } from '../components/settings-panel';

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

type AgentTab = 'accounts' | 'rules';

export function AccountsScreen(props: { nowMs?: number }): ReactElement {
  const { state, dispatch } = useStore();
  const clock = useNow();
  const nowMs = props.nowMs ?? clock;
  const [tab, setTab] = useState<AgentTab>('accounts');
  const [connecting, setConnecting] = useState(false);

  const { status, error, reload } = useSnapshotLoad(async (api): Promise<SnapshotPatch> => {
    const [page, settings] = await Promise.all([api.listAccounts({ limit: 200 }), api.getSettings()]);
    const accounts = page.items;
    const profilePages = await Promise.all(accounts.map((account) => api.listProfiles(account.id, { limit: 200 })));
    const profiles = profilePages.flatMap((p) => p.items);
    return { accounts: byId(accounts), settings, profiles: byId(profiles) };
  }, []);

  const accounts = Object.values(state.accounts);
  const profiles = Object.values(state.profiles);
  const capacity = profiles.filter((p) => p.state === 'active').reduce((sum, p) => sum + p.max_parallel, 0);

  return (
    <div data-testid="screen-accounts">
      <div className="row wrapf" style={{ marginBottom: 16 }}>
        <div>
          <h1>Agents</h1>
          <div className="page-sub">Who plans, who builds, who checks.</div>
        </div>
        <span className="sp" />
        <div className="seg" role="group" aria-label="Agents view">
          <button type="button" aria-pressed={tab === 'accounts'} data-testid="agents-tab-accounts" onClick={() => setTab('accounts')}>
            Accounts
          </button>
          <button type="button" aria-pressed={tab === 'rules'} data-testid="agents-tab-rules" onClick={() => setTab('rules')}>
            Rules
          </button>
        </div>
        <button
          type="button"
          className="btn btn-blue"
          data-testid="connect-account"
          aria-expanded={connecting}
          onClick={() => setConnecting((v) => !v)}
        >
          Connect account
        </button>
      </div>

      {status === 'loading' ? <LoadingBlock testid="accounts-loading" text="Loading agents…" /> : null}

      {status === 'error' ? (
        <ErrorBlock testid="accounts-error" problem={error as Error} onRetry={reload} />
      ) : null}

      {status === 'ready' && tab === 'accounts' ? (
        <div className="stack" style={{ gap: 0 }}>
          <div style={{ marginBottom: 16 }}>
            <RoleCoverage profiles={profiles} capacity={capacity} />
          </div>
          {accounts.length === 0 ? (
            <EmptyBlock testid="accounts-empty" text="No accounts yet. Add one to start a run." />
          ) : (
            <AccountsList
              accounts={accounts}
              profiles={profiles}
              settings={state.settings}
              nowMs={nowMs}
              sessions={Object.values(state.sessions)}
            />
          )}
        </div>
      ) : null}

      {connecting ? (
        <aside className="drawer" data-testid="connect-drawer" aria-label="Connect an account">
          <div className="row" style={{ marginBottom: 10 }}>
            <h3 style={{ fontSize: 16 }}>Connect an account</h3>
            <span className="sp" />
            <button type="button" className="btn btn-secondary sm" data-testid="connect-close" onClick={() => setConnecting(false)}>
              Close
            </button>
          </div>
            <AccountForm
              onCreated={(account) => {
                setConnecting(true);
                dispatch({
                  type: 'snapshot',
                  patch: { accounts: { [account.id]: account } },
                  startedAtEventId: state.lastEventId,
                });
              }}
            />
        </aside>
      ) : null}

      {status === 'ready' && tab === 'rules' ? (
        <div className="stack">
          {state.settings !== null ? <SettingsPanel settings={state.settings} /> : null}
          <RulesPanel profiles={profiles} />
        </div>
      ) : null}
    </div>
  );
}
