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
import { GATE_COLOR, GATE_NAMES, GATE_WORD, taskGates } from '../lib/task-gates';
import { depsLabel } from '../lib/deps-label';

const SKIPPABLE_STATES: TaskState[] = ['blocked', 'ready', 'building', 'checking', 'qa', 'needs_you'];

function actionErrorMessage(e: unknown): string {
  if (isApiError(e) && e.code === 'budget_exhausted') return 'Run budget used up. Resume the run first.';
  return errorMessage(e);
}

export function TaskPane(props: {
  task: Task | null; run: Run; sessions: Session[]; checks: CheckResult[] | undefined;
  findings: Finding[] | undefined; notes: MemoryNote[]; detailError: boolean;
  allTasks?: Task[]; onClose?: () => void;
}): ReactElement {
  const { task, sessions, checks, findings, notes, detailError } = props;
  const allTasks = props.allTasks ?? [];
  const [guidance, setGuidance] = useState('');
  const api = useApi();
  const { state, dispatch } = useStore();
  const [actionError, setActionError] = useState<string | null>(null);
  const [skipOpen, setSkipOpen] = useState(false);

  if (task === null) {
    return <p className="muted" data-testid="task-pane-empty">Select a task to see its checks and log.</p>;
  }

  const taskId = task.id;
  const startedAtEventId = state.lastEventId;

  async function retry(): Promise<void> {
    try {
      const text = guidance.trim();
      const updated = text === '' ? await api.retryTask(taskId) : await api.retryTask(taskId, { guidance: text });
      setGuidance('');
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

  const gates = taskGates(task, sessions);
  const unblocks = allTasks.filter((t) => t.deps.includes(task.id));
  const live = sessions.some((x) => x.state === 'starting' || x.state === 'running');

  return (
    <aside className="drawer" data-testid="task-pane" aria-label="Task details">
      <div className="row">
        <span className="muted mono" style={{ fontSize: 12 }}>t{task.n} · try {Math.min(task.attempt + 1, 3)} of 3</span>
        <span className="sp" />
        <span data-testid="task-pane-state">
          <StatusBadge {...taskBadge(task.state)} />
        </span>
        {props.onClose !== undefined ? (
          <button type="button" className="btn btn-secondary sm" data-testid="task-pane-close" onClick={props.onClose}>
            Close
          </button>
        ) : null}
      </div>
      <h2 style={{ fontSize: 16, margin: '6px 0 10px' }} data-testid="task-pane-title">t{task.n} {task.title}</h2>
      <div className="gates" data-testid="task-pane-gates">
        {gates.map((g, i) => (
          <div key={GATE_NAMES[i]}>
            <div className="gb" style={{ background: GATE_COLOR[g] }} />
            <div className="gl">{GATE_NAMES[i]}</div>
            <div className="gs">{GATE_WORD[g]}</div>
          </div>
        ))}
      </div>
      {task.needs_reason !== null ? (
        <div className="dsec">
          <p data-testid="task-pane-needs-reason">{needsYouText(task.needs_reason)}</p>
        </div>
      ) : null}
      {task.last_failure !== null ? (
        <div className="dsec">
          <div className="t">Last failure</div>
          <pre className="pre" data-testid="task-pane-last-failure">{task.last_failure}</pre>
        </div>
      ) : null}
      <div className="dsec">
        <div className="t">What to build</div>
        <p data-testid="task-pane-description" style={{ fontSize: 13 }}>{task.description}</p>
      </div>
      <ChecksList checks={checks} error={detailError} />
      <FindingsList findings={findings} />
      <div className="dsec" data-testid="task-pane-deps">
        <div className="t">Dependencies</div>
        <div className="kvs">
          <span className="muted">Needs:</span> {depsLabel(task) === '-' ? 'No dependencies' : depsLabel(task)}
          <br />
          <span className="muted">Unblocks:</span>{' '}
          {unblocks.length === 0 ? 'Nothing. No task waits on it.' : unblocks.map((t) => 't' + t.n).join(', ')}
        </div>
      </div>
      <div className="dsec" data-testid="task-pane-branch">
        <div className="t">Branch and merge</div>
        <div className="mono" style={{ fontSize: 12 }}>{task.branch ?? 'Not created yet'}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {task.state === 'merged'
            ? `Merged into the run branch${task.merged_sha !== null ? ' at ' + task.merged_sha.slice(0, 8) : ''}. Sub-branch deleted, session closed.`
            : live
              ? 'Live. Kept until the merge succeeds.'
              : task.branch === null
                ? 'Created when its dependencies are merged.'
                : 'Kept until the merge succeeds.'}
        </div>
      </div>
      <SessionLog sessions={sessions} />
      <MemoryNotes notes={notes} taskId={taskId} />
      <div className="dsec">
        <label htmlFor="task-guidance">Guidance for the next attempt</label>
        <textarea
          id="task-guidance"
          data-testid="task-guidance"
          rows={2}
          value={guidance}
          placeholder="e.g. reuse the existing pagination helper"
          onChange={(e) => setGuidance(e.target.value)}
        />
        <div className="row wrapf" style={{ marginTop: 8, gap: 8 }}>
          {canRetry ? (
            <button type="button" className="btn btn-blue sm" data-testid="task-retry" onClick={() => void retry()}>
              {guidance.trim() === '' ? 'Retry' : 'Retry with guidance'}
            </button>
          ) : null}
          {canSkip ? (
            <button type="button" className="btn btn-destructive sm" data-testid="task-skip" onClick={() => setSkipOpen(true)}>
              Skip
            </button>
          ) : null}
        </div>
        {!canRetry ? (
          <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>Retry is available once the task needs you.</p>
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
    </aside>
  );
}
