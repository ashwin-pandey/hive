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
import { SettingsPanel } from '../components/settings-panel';

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

export function AccountsScreen(props: { nowMs?: number }): ReactElement {
  const { state, dispatch } = useStore();
  const clock = useNow();
  const nowMs = props.nowMs ?? clock;

  const { status, error, reload } = useSnapshotLoad(async (api): Promise<SnapshotPatch> => {
    const [page, settings] = await Promise.all([api.listAccounts({ limit: 200 }), api.getSettings()]);
    const accounts = page.items;
    const profilePages = await Promise.all(accounts.map((account) => api.listProfiles(account.id, { limit: 200 })));
    const profiles = profilePages.flatMap((p) => p.items);
    return { accounts: byId(accounts), settings, profiles: byId(profiles) };
  }, []);

  const accounts = Object.values(state.accounts);

  return (
    <div data-testid="screen-accounts" className="stack">
      <h1>Accounts</h1>

      {status === 'loading' ? <LoadingBlock testid="accounts-loading" /> : null}

      {status === 'error' ? (
        <ErrorBlock testid="accounts-error" problem={error as Error} onRetry={reload} />
      ) : null}

      {status === 'ready' ? (
        <>
          <RoleCoverage profiles={Object.values(state.profiles)} />
          {state.settings !== null ? <SettingsPanel settings={state.settings} /> : null}
          <AccountForm
            onCreated={(account) =>
              dispatch({
                type: 'snapshot',
                patch: { accounts: { [account.id]: account } },
                startedAtEventId: state.lastEventId,
              })
            }
          />
          {accounts.length === 0 ? (
            <EmptyBlock testid="accounts-empty" text="No accounts yet. Add one to start a run." />
          ) : (
            <AccountsList
              accounts={accounts}
              profiles={Object.values(state.profiles)}
              settings={state.settings}
              nowMs={nowMs}
            />
          )}
        </>
      ) : null}
    </div>
  );
}
