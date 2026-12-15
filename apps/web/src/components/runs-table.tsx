import { runTitle } from '../lib/run-title';
import type { ReactElement } from 'react';
import type { Run } from '../api/types';
import { relativeTime } from '../lib/format';
import { Link } from './link';
import { StatusBadge } from './status-badge';
import { runBadge } from '../lib/run-badge';
import { runProgressText } from '../lib/run-progress-text';

const PROGRESS_COLOR = { blue: '#2A66F2', sun: '#F2A500', rust: '#D9522B', leaf: '#2BA84A', muted: '#8E8B7E' } as const;

function progressOf(run: Run): number {
  const total = Object.values(run.task_counts).reduce((a, b) => a + b, 0);
  return total === 0 ? 0 : Math.round((run.task_counts.merged / total) * 100);
}

export function RunsTable(props: { runs: Run[]; onOpen: (runId: string) => void; nowMs: number }): ReactElement {
  return (
    <div className="table-scroll">
      <table className="table" data-testid="runs-table">
        <thead>
          <tr>
            <th>Run</th>
            <th>Goal</th>
            <th>Repository</th>
            <th>Progress</th>
            <th>State</th>
            <th>Ticket</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {props.runs.map((run) => {
            const badge = runBadge(run.state);
            const pct = progressOf(run);
            return (
              <tr key={run.id} data-testid={'run-row-' + run.id}>
                <td className="mono">{run.id}</td>
                <td>
                  <Link
                    to={'/runs/' + run.id}
                    className="table-link"
                    title={run.goal}
                    data-testid={'run-link-' + run.id}
                    onClick={() => props.onOpen(run.id)}
                  >
                    {runTitle(run.goal)}
                  </Link>
                  {run.task_counts.needs_you > 0 ? (
                    <span className="chip c-bad needs-chip" data-testid={'run-needs-you-' + run.id}>
                      {run.task_counts.needs_you} need you
                    </span>
                  ) : null}
                </td>
                <td className="mono" style={{ fontSize: 12 }}>
                  {run.repo}
                  <br />
                  <span className="muted">from {run.base_branch}</span>
                </td>
                <td className="progress-cell">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="muted" style={{ fontSize: 12 }} data-testid={'run-progress-' + run.id}>
                      {runProgressText(run)}
                    </span>
                    <span className="sp" />
                    <span className="mono" style={{ fontSize: 12 }}>{pct}%</span>
                  </div>
                  <div className="bar" aria-hidden="true">
                    <div className="bar-fill" style={{ width: pct + '%', background: PROGRESS_COLOR[badge.tone] }} />
                  </div>
                </td>
                <td>
                  <span data-testid={'run-state-' + run.id}>
                    <StatusBadge {...badge} />
                  </span>
                </td>
                <td>{run.ticket ?? '-'}</td>
                <td className="muted">{relativeTime(run.updated_at, props.nowMs)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
