import { useState } from 'react';
import type { ReactElement } from 'react';
import type { CheckResult, Finding, MemoryNote, Run, Session, Task, TaskState } from '../api/types';
import { errorMessage, isApiError } from '../api/api-error';
import { useApi } from '../api/use-api';
import { useStore } from '../state/use-store';
import { taskBadge } from '../lib/task-badge';
import { needsYouText } from '../lib/needs-you-text';
import { StatusBadge } from './status-badge';
import { ConfirmDialog } from './confirm-dialog';
import { ChecksList } from './checks-list';
import { FindingsList } from './findings-list';
import { SessionLog } from './session-log';
import { MemoryNotes } from './memory-notes';

const SKIPPABLE_STATES: TaskState[] = ['blocked', 'ready', 'building', 'checking', 'qa', 'needs_you'];

function actionErrorMessage(e: unknown): string {
  if (isApiError(e) && e.code === 'budget_exhausted') return 'Run budget used up. Resume the run first.';
  return errorMessage(e);
}

export function TaskPane(props: {
  task: Task | null; run: Run; sessions: Session[]; checks: CheckResult[] | undefined;
  findings: Finding[] | undefined; notes: MemoryNote[]; detailError: boolean;
}): ReactElement {
  const { task, sessions, checks, findings, notes, detailError } = props;
  const api = useApi();
  const { state, dispatch } = useStore();
  const [actionError, setActionError] = useState<string | null>(null);
  const [skipOpen, setSkipOpen] = useState(false);

  if (task === null) {
    return <div className="card muted" data-testid="task-pane-empty">Select a task to see its checks and log.</div>;
  }

  const taskId = task.id;
  const startedAtEventId = state.lastEventId;

  async function retry(): Promise<void> {
    try {
      const updated = await api.retryTask(taskId);
      dispatch({ type: 'snapshot', patch: { tasks: { [taskId]: updated } }, startedAtEventId });
      setActionError(null);
    } catch (e) {
      setActionError(actionErrorMessage(e));
    }
  }

  async function skip(): Promise<void> {
    setSkipOpen(false);
    try {
      const updated = await api.skipTask(taskId);
      dispatch({ type: 'snapshot', patch: { tasks: { [taskId]: updated } }, startedAtEventId });
      setActionError(null);
    } catch (e) {
      setActionError(actionErrorMessage(e));
    }
  }

  const canRetry = task.state === 'needs_you';
  const canSkip = SKIPPABLE_STATES.includes(task.state);

  return (
    <section className="card stack" data-testid="task-pane">
      <h2 data-testid="task-pane-title">t{task.n} {task.title}</h2>
      <span data-testid="task-pane-state">
        <StatusBadge {...taskBadge(task.state)} />
      </span>
      {task.needs_reason !== null ? (
        <p data-testid="task-pane-needs-reason">{needsYouText(task.needs_reason)}</p>
      ) : null}
      {task.last_failure !== null ? (
        <pre className="pre mono" data-testid="task-pane-last-failure">{task.last_failure}</pre>
      ) : null}
      <p data-testid="task-pane-description">{task.description}</p>
      <div>
        {canRetry ? (
          <button type="button" className="btn btn-primary" data-testid="task-retry" onClick={() => void retry()}>
            Retry
          </button>
        ) : null}
        {canSkip ? (
          <button type="button" className="btn btn-destructive" data-testid="task-skip" onClick={() => setSkipOpen(true)}>
            Skip
          </button>
        ) : null}
      </div>
      {actionError !== null ? (
        <p role="alert" data-testid="task-action-error">{actionError}</p>
      ) : null}
      <ConfirmDialog
        open={skipOpen}
        testid="confirm-skip-task"
        title="Skip this task?"
        body="The task is marked skipped and its session stops."
        confirmLabel="Skip task"
        onConfirm={() => void skip()}
        onCancel={() => setSkipOpen(false)}
      />
      <ChecksList checks={checks} error={detailError} />
      <FindingsList findings={findings} />
      <SessionLog sessions={sessions} />
      <MemoryNotes notes={notes} taskId={taskId} />
    </section>
  );
}
