import { useState } from 'react';
import { runBadge } from '../lib/run-badge';
import { navigate } from '../router';
import type { ReactElement } from 'react';
import type { Run, RunState } from '../api/types';
import { useApi } from '../api/use-api';
import { StartRunForm } from '../components/start-run-form';
import { RunsFilter, inView } from '../components/runs-filter';
import type { RunsView } from '../components/runs-filter';
import { RunsTable } from '../components/runs-table';
import { LoadingBlock } from '../components/loading-block';
import { ErrorBlock } from '../components/error-block';
import { EmptyBlock } from '../components/empty-block';
import { useSnapshotLoad } from '../state/use-snapshot-load';
import { loadSnapshot } from '../state/load-snapshot';
import { useStore } from '../state/use-store';
import { useNow } from '../state/use-now';

const PAGE_SIZE = 50;

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

export function RunsListScreen(props: { stateFilter: RunState | null }): ReactElement {
  const { stateFilter } = props;
  const api = useApi();
  const { state, dispatch } = useStore();
  const nowMs = useNow();
  const [loadingMore, setLoadingMore] = useState(false);
  const [view, setView] = useState<RunsView>('all');

  const { status, error, reload } = useSnapshotLoad(
    async (client) => {
      const [runs, accounts, github] = await Promise.all([
        client.listRuns({ limit: PAGE_SIZE, offset: 0, ...(stateFilter ? { state: stateFilter } : {}) }),
        client.listAccounts({ limit: 200 }),
        client.getGithubStatus(),
      ]);
      return {
        runs: byId(runs.items),
        runOrder: runs.items.map((r) => r.id),
        runsTotal: runs.total,
        accounts: byId(accounts.items),
        github,
      };
    },
    [stateFilter],
  );

  const shown: Run[] = [];
  for (const id of state.runOrder) {
    const run = state.runs[id];
    if (run === undefined) continue;
    if (stateFilter !== null && run.state !== stateFilter) continue;
    if (!inView(run, view)) continue;
    shown.push(run);
  }

  function onLoadMore(): void {
    setLoadingMore(true);
    const current = state;
    loadSnapshot({ getState: () => current, dispatch }, async () => {
      const page = await api.listRuns({
        limit: PAGE_SIZE,
        offset: current.runOrder.length,
        ...(stateFilter ? { state: stateFilter } : {}),
      });
      const known = new Set(current.runOrder);
      const fresh = page.items.filter((r) => !known.has(r.id));
      return {
        runs: { ...current.runs, ...byId(page.items) },
        runOrder: [...current.runOrder, ...fresh.map((r) => r.id)],
        runsTotal: page.total,
      };
    })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  }

  return (
    <div data-testid="screen-runs">
      <h1>Runs</h1>
      <p className="page-sub" style={{ marginBottom: 16 }}>
        Point at a GitHub repo, describe the goal, approve the plan, and watch it get built.
      </p>
      <StartRunForm
        accounts={Object.values(state.accounts)}
        profiles={Object.values(state.profiles)}
        github={state.github}
        runs={Object.values(state.runs)}
        settings={state.settings}
        onCreated={() => undefined}
      />
      <div className="card table-card">
        <div className="row table-head">
          <h2>All runs</h2>
          {stateFilter !== null ? (
            <span className="chip c-info" data-testid="runs-state-filter">
              State: {runBadge(stateFilter).label}{' '}
              <button
                type="button"
                aria-label="Clear the state filter"
                data-testid="runs-state-filter-clear"
                style={{ border: 0, background: 'none', cursor: 'pointer', color: 'inherit', padding: 0 }}
                onClick={() => navigate('/runs')}
              >
                ×
              </button>
            </span>
          ) : null}
          <span className="sp" />
          <RunsFilter value={view} onChange={setView} />
        </div>
        {status === 'loading' ? (
          <LoadingBlock testid="runs-loading" text="Loading your runs…" />
        ) : status === 'error' ? (
          <ErrorBlock testid="runs-error" problem={error as Error} onRetry={reload} />
        ) : shown.length === 0 ? (
          <EmptyBlock testid="runs-empty" text="No runs yet. Start one above." />
        ) : (
          <RunsTable runs={shown} onOpen={() => undefined} nowMs={nowMs} />
        )}
      </div>
      {status === 'ready' && state.runsTotal > state.runOrder.length ? (
        <button
          type="button"
          className="btn btn-secondary"
          data-testid="runs-load-more"
          disabled={loadingMore}
          onClick={onLoadMore}
        >
          Load more
        </button>
      ) : null}
    </div>
  );
}
