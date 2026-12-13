import { useMemo } from 'react';
import type { ReactElement } from 'react';
import type { Run } from '../api/types';
import { isApiError } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { useSnapshotLoad } from '../state/use-snapshot-load';
import { useNow } from '../state/use-now';
import { navigate } from '../router';
import { filterByPhase } from '../lib/filter-by-phase';
import { phasesOf } from '../lib/phases-of';
import { RunHeader } from '../components/run-header';
import { PhaseTabs } from '../components/phase-tabs';
import { TaskTable } from '../components/task-table';
import { TaskPane } from '../components/task-pane';
import { LoadingBlock } from '../components/loading-block';
import { ErrorBlock } from '../components/error-block';
import { EmptyBlock } from '../components/empty-block';
import { Link } from '../components/link';
import { NeedsYouBanner } from '../components/banners/needs-you-banner';
import { LimitBanner } from '../components/banners/limit-banner';
import { BudgetBanner } from '../components/banners/budget-banner';
import { FinalCheckBanner } from '../components/banners/final-check-banner';
import { AwaitingPlanBanner } from '../components/banners/awaiting-plan-banner';

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

export function RunDetailScreen(props: { runId: string; taskId: string | null; phase: string; nowMs?: number }): ReactElement {
  const { runId, taskId, phase } = props;
  const { state, dispatch } = useStore();
  const api = useApi();
  const clock = useNow();
  const nowMs = props.nowMs ?? clock;

  const runLoad = useSnapshotLoad(
    async (client) => {
      const [run, tasks, sessions, notes, accounts] = await Promise.all([
        client.getRun(runId),
        client.listTasks(runId, { limit: 200 }),
        client.listSessions(runId, { limit: 200 }),
        client.listMemoryNotes(runId, { limit: 200 }),
        client.listAccounts({ limit: 200 }),
      ]);
      return {
        runs: { [runId]: run },
        tasks: byId(tasks.items),
        tasksLoaded: { [runId]: true },
        sessions: byId(sessions.items),
        memory: { [runId]: notes.items },
        accounts: byId(accounts.items),
      };
    },
    [runId],
  );

  const detailLoad = useSnapshotLoad(
    async (client) => {
      if (taskId === null) return {};
      const [checks, findings] = await Promise.all([
        client.listTaskChecks(taskId, { limit: 200 }),
        client.listTaskFindings(taskId, { limit: 200 }),
      ]);
      return {
        checks: { [taskId]: checks.items },
        findings: { [taskId]: findings.items },
      };
    },
    [taskId],
  );

  const run: Run | undefined = state.runs[runId];

  const runTasks = useMemo(
    () =>
      Object.values(state.tasks)
        .filter((task) => task.run_id === runId)
        .sort((a, b) => a.n - b.n),
    [state.tasks, runId],
  );

  const applyRunAction = async (call: () => Promise<Run>): Promise<void> => {
    const updated = await call();
    dispatch({
      type: 'snapshot',
      patch: { runs: { [runId]: updated } },
      startedAtEventId: state.lastEventId,
    });
  };

  const onPause = (): Promise<void> => applyRunAction(() => api.pauseRun(runId));
  const onResume = (): Promise<void> => applyRunAction(() => api.resumeRun(runId));
  const onCancel = (): Promise<void> => applyRunAction(() => api.cancelRun(runId));
  const resumeQuiet = (): void => {
    void onResume().catch(() => undefined);
  };

  const onSelectTask = (selected: string): void => {
    navigate('/runs/' + runId + '?task=' + selected + (phase !== 'all' ? '&phase=' + phase : ''));
  };

  const onSelectPhase = (slug: string): void => {
    const parts: string[] = [];
    if (taskId !== null) parts.push('task=' + taskId);
    if (slug !== 'all') parts.push('phase=' + slug);
    navigate('/runs/' + runId + (taskId !== null || slug !== 'all' ? '?' : '') + parts.join('&'));
  };

  let content: ReactElement;
  // A reload with a run already on screen (e.g. after a 409 from RunHeader) keeps the content mounted,
  // so the header's action error survives the refresh.
  if (runLoad.status === 'error') {
    const error = runLoad.error;
    content = isApiError(error) && error.status === 404 ? (
      <div className="card" data-testid="run-not-found">
        Run not found. <Link to="/runs">Back to runs</Link>
      </div>
    ) : (
      <ErrorBlock testid="run-error" problem={error as Error} onRetry={runLoad.reload} />
    );
  } else if (run === undefined) {
    content = <LoadingBlock testid="run-loading" />;
  } else {
    const task = taskId !== null ? state.tasks[taskId] ?? null : null;
    const sessions = taskId !== null ? Object.values(state.sessions).filter((s) => s.task_id === taskId) : [];
    content = (
      <>
        <RunHeader
          run={run}
          onPause={onPause}
          onResume={onResume}
          onCancel={onCancel}
          onConflict={runLoad.reload}
        />
        <NeedsYouBanner run={run} tasks={runTasks} />
        <LimitBanner accounts={Object.values(state.accounts)} run={run} nowMs={nowMs} onResume={resumeQuiet} />
        <BudgetBanner run={run} onResume={resumeQuiet} />
        <FinalCheckBanner run={run} onResume={resumeQuiet} />
        <AwaitingPlanBanner run={run} />
        <PhaseTabs phases={phasesOf(runTasks)} active={phase} onSelect={onSelectPhase} />
        {runTasks.length === 0 ? (
          <EmptyBlock testid="task-table-empty" text="No tasks yet. Approve the plan to create them." />
        ) : (
          <TaskTable tasks={filterByPhase(runTasks, phase)} selectedId={taskId} onSelect={onSelectTask} />
        )}
        <TaskPane
          task={task}
          run={run}
          sessions={sessions}
          checks={taskId !== null ? state.checks[taskId] : undefined}
          findings={taskId !== null ? state.findings[taskId] : undefined}
          notes={state.memory[runId] ?? []}
          detailError={detailLoad.status === 'error'}
        />
      </>
    );
  }

  return (
    <div data-testid="screen-run" className="stack">
      {content}
    </div>
  );
}
