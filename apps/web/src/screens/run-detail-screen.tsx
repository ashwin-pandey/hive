import { useMemo } from 'react';
import type { ReactElement } from 'react';
import type { Run } from '../api/types';
import { isApiError } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { useSnapshotLoad } from '../state/use-snapshot-load';
import { useNow } from '../state/use-now';
import { navigate } from '../router';
import type { RunTab } from '../router';
import { RunTiles } from '../components/run-tiles';
import { TaskBoard } from '../components/task-board';
import { SessionSwimlane } from '../components/session-swimlane';
import { ActivityPanel } from '../components/activity-panel';
import { BranchesTab } from '../components/branches-tab';
import { MemoryTab } from '../components/memory-tab';
import { PlanReviewScreen } from './plan-review-screen';
import { filterByPhase } from '../lib/filter-by-phase';
import { phasesOf } from '../lib/phases-of';
import { phaseSlug } from '../lib/format';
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

export function RunDetailScreen(props: {
  runId: string; taskId: string | null; phase: string; tab?: RunTab | null; nowMs?: number;
}): ReactElement {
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

  const tab: RunTab = props.tab ?? (run !== undefined && (run.state === 'planning' || run.state === 'awaiting_approval') ? 'plan' : 'timeline');

  const hrefFor = (next: { task?: string | null; phase?: string; tab?: RunTab }): string => {
    const t = next.task === undefined ? taskId : next.task;
    const ph = next.phase ?? phase;
    const tb = next.tab ?? props.tab ?? null;
    const parts: string[] = [];
    if (t !== null) parts.push('task=' + t);
    if (ph !== 'all') parts.push('phase=' + ph);
    if (tb !== null && tb !== 'timeline') parts.push('tab=' + tb);
    return '/runs/' + runId + (parts.length > 0 ? '?' + parts.join('&') : '');
  };
  const onSelectTask = (selected: string): void => navigate(hrefFor({ task: selected, tab: 'timeline' }));
  const onSelectPhase = (slug: string): void => navigate(hrefFor({ phase: slug }));
  const onSelectTab = (next: RunTab): void => navigate(hrefFor({ tab: next, task: next === 'timeline' ? taskId : null }));
  const onCloseTask = (): void => navigate(hrefFor({ task: null }));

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
    content = <LoadingBlock testid="run-loading" text="Loading the run…" />;
  } else {
    const task = taskId !== null ? state.tasks[taskId] ?? null : null;
    const runSessions = Object.values(state.sessions).filter((x) => x.run_id === runId);
    const sessions = taskId !== null ? runSessions.filter((x) => x.task_id === taskId) : [];
    const accounts = Object.values(state.accounts);
    const mergedByPhase: Record<string, number> = {};
    for (const t of runTasks) {
      const slug = phaseSlug(t.phase);
      mergedByPhase[slug] = (mergedByPhase[slug] ?? 0) + (t.state === 'merged' ? 1 : 0);
    }
    const TABS: Array<[RunTab, string]> = [
      ['timeline', 'Timeline'],
      ['plan', 'Plan'],
      ['branches', 'Branches'],
      ['memory', 'Memory'],
    ];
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
        <LimitBanner accounts={accounts} run={run} nowMs={nowMs} onResume={resumeQuiet} />
        <BudgetBanner run={run} onResume={resumeQuiet} />
        <FinalCheckBanner run={run} onResume={resumeQuiet} />
        <AwaitingPlanBanner run={run} />
        {run.state === 'planning' || run.state === 'running' || run.state === 'finishing' || runSessions.length > 0 ? (
          <ActivityPanel
            run={run}
            sessions={runSessions}
            tasks={runTasks}
            accounts={accounts}
            profiles={Object.values(state.profiles)}
            nowMs={nowMs}
          />
        ) : null}
        <div className="tabs" role="tablist" aria-label="Run views" data-testid="run-tabs">
          {TABS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              className="tab"
              id={'run-tab-' + k}
              aria-selected={tab === k ? 'true' : 'false'}
              data-testid={'run-tab-' + k}
              onClick={() => onSelectTab(k)}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'timeline' ? (
          <div className="stack" role="tabpanel" aria-labelledby="run-tab-timeline">
            <RunTiles run={run} tasks={runTasks} sessions={runSessions} accounts={accounts} />
            {runTasks.length > 0 ? (
              <div className="card">
                <div className="section-head">
                  <h2>Task pipeline</h2>
                  <span className="hint-inline">This run only. Click a card to inspect it.</span>
                </div>
                <TaskBoard tasks={runTasks} selectedId={taskId} onSelect={onSelectTask} />
              </div>
            ) : null}
            <SessionSwimlane
              sessions={runSessions}
              tasks={runTasks}
              profiles={Object.values(state.profiles)}
              accounts={accounts}
              nowMs={nowMs}
              onSelect={(id) => {
                if (id !== null) onSelectTask(id);
              }}
            />
            <div className="card" style={{ padding: '0 0 8px' }}>
              <PhaseTabs
                phases={phasesOf(runTasks)}
                active={phase}
                onSelect={onSelectPhase}
                merged={mergedByPhase}
              />
              {runTasks.length === 0 ? (
                <EmptyBlock testid="task-table-empty" text="No tasks yet. Approve the plan to create them." />
              ) : (
                <TaskTable
                  tasks={filterByPhase(runTasks, phase)}
                  selectedId={taskId}
                  onSelect={onSelectTask}
                  sessions={runSessions}
                />
              )}
            </div>
            <TaskPane
              task={task}
              run={run}
              sessions={sessions}
              checks={taskId !== null ? state.checks[taskId] : undefined}
              findings={taskId !== null ? state.findings[taskId] : undefined}
              notes={state.memory[runId] ?? []}
              detailError={detailLoad.status === 'error'}
              allTasks={runTasks}
              onClose={onCloseTask}
            />
          </div>
        ) : null}
        {tab === 'plan' ? (
          <div role="tabpanel" aria-labelledby="run-tab-plan">
            <PlanReviewScreen runId={runId} />
          </div>
        ) : null}
        {tab === 'branches' ? (
          <div role="tabpanel" aria-labelledby="run-tab-branches">
            <BranchesTab run={run} tasks={runTasks} sessions={runSessions} />
          </div>
        ) : null}
        {tab === 'memory' ? (
          <div role="tabpanel" aria-labelledby="run-tab-memory">
            <MemoryTab run={run} tasks={runTasks} notes={state.memory[runId] ?? []} />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div data-testid="screen-run">
      {content}
    </div>
  );
}
