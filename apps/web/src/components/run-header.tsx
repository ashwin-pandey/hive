import { runTitle } from '../lib/run-title';
import { useState } from 'react';
import type { ReactElement } from 'react';
import type { Run, RunPauseReason } from '../api/types';
import { errorMessage, isApiError } from '../api/api-error';
import { ConfirmDialog } from './confirm-dialog';
import { Link } from './link';
import { StatusBadge } from './status-badge';
import { runBadge } from '../lib/run-badge';
import { isTerminalRun } from '../lib/is-terminal-run';

const PAUSE_REASON_TEXT: Record<RunPauseReason, string> = {
  user: 'Paused by you',
  budget: 'Session budget used',
  limit: 'Usage limit reached',
  final_check_failed: 'Final checks failed',
};

const CONFLICT_MESSAGE = 'The run changed state; refreshed.';

export function RunHeader(props: {
  run: Run; onPause: () => Promise<void>; onResume: () => Promise<void>; onCancel: () => Promise<void>; onConflict?: () => void;
}): ReactElement {
  const { run, onPause, onResume, onCancel, onConflict } = props;
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const attempt = async (action: () => Promise<void>): Promise<void> => {
    setError(null);
    try {
      await action();
    } catch (e) {
      if (isApiError(e) && e.code === 'conflict_state') {
        setError(CONFLICT_MESSAGE);
        onConflict?.();
      } else {
        setError(errorMessage(e));
      }
    }
  };

  const badge = runBadge(run.state);
  const pauseText = run.state === 'paused' && run.pause_reason !== null ? PAUSE_REASON_TEXT[run.pause_reason] : null;

  return (
    <section className="run-head" data-testid="run-header">
      <div className="titles">
        <div>
          <h1 data-testid="run-goal" title={run.goal}>{runTitle(run.goal)}</h1>
          <span data-testid="run-state"><StatusBadge tone={badge.tone} label={badge.label} /></span>
          {pauseText !== null && <span className="muted" style={{ marginLeft: 8 }} data-testid="run-pause-reason">{pauseText}</span>}
        </div>
        <div className="run-meta mono">
          <span data-testid="run-repo">{run.repo}</span>
          <span>from {run.base_branch}</span>
          <span data-testid="run-branch">{run.run_branch}</span>
          {run.ticket !== null && <span data-testid="run-ticket">{run.ticket}</span>}
          <span data-testid="run-preset">{run.preset === 'standard' ? 'Standard' : 'Strict'} permissions</span>
          <span data-testid="run-budget">
            {run.session_budget === null ? 'No budget yet' : `${run.sessions_used} of ${run.session_budget} sessions`}
          </span>
        </div>
      </div>
      <div className="run-actions">
        {run.pr_url !== null && (
          <a className="btn btn-secondary" data-testid="run-pr-link" href={run.pr_url} target="_blank" rel="noreferrer">
            Pull request
          </a>
        )}
        {(run.state === 'planning' || run.state === 'awaiting_approval') && (
          <Link to={`/runs/${run.id}/plan`} className="btn btn-secondary" data-testid="run-plan-link">
            Review plan
          </Link>
        )}
        {run.state === 'running' && (
          <button type="button" className="btn btn-secondary" data-testid="run-pause" onClick={() => void attempt(onPause)}>
            Pause
          </button>
        )}
        {run.state === 'paused' && (
          <button type="button" className="btn btn-secondary" data-testid="run-resume" onClick={() => void attempt(onResume)}>
            Resume
          </button>
        )}
        {!isTerminalRun(run.state) && (
          <button type="button" className="btn btn-destructive" data-testid="run-cancel" onClick={() => setConfirmOpen(true)}>
            Cancel
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        testid="confirm-cancel-run"
        title="Cancel this run?"
        body="Running sessions stop. Merged work stays on the run branch."
        confirmLabel="Cancel run"
        onConfirm={() => {
          setConfirmOpen(false);
          void attempt(onCancel);
        }}
        onCancel={() => setConfirmOpen(false)}
      />

      {error !== null && <p role="alert" data-testid="run-action-error" style={{ flexBasis: '100%' }}>{error}</p>}
    </section>
  );
}
