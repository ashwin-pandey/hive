import type { ReactElement } from 'react';
import type { Run } from '../api/types';
import { relativeTime } from '../lib/format';
import { Link } from './link';
import { StatusBadge } from './status-badge';
import { runBadge } from '../lib/run-badge';
import { runProgressText } from '../lib/run-progress-text';

export function RunsTable(props: { runs: Run[]; onOpen: (runId: string) => void; nowMs: number }): ReactElement {
  return (
    <table className="table" data-testid="runs-table">
      <thead>
        <tr>
          <th>Goal</th>
          <th>Repository</th>
          <th>State</th>
          <th>Progress</th>
          <th>Ticket</th>
          <th>Updated</th>
        </tr>
      </thead>
      <tbody>
        {props.runs.map((run) => (
          <tr key={run.id} data-testid={'run-row-' + run.id}>
            <td>
              <Link to={'/runs/' + run.id} data-testid={'run-link-' + run.id} onClick={() => props.onOpen(run.id)}>
                {run.goal}
              </Link>
              {run.task_counts.needs_you > 0 ? (
                <span className="chip" data-testid={'run-needs-you-' + run.id}>
                  {run.task_counts.needs_you} need you
                </span>
              ) : null}
            </td>
            <td>{run.repo}</td>
            <td>
              <span data-testid={'run-state-' + run.id}>
                <StatusBadge {...runBadge(run.state)} />
              </span>
            </td>
            <td>
              <span data-testid={'run-progress-' + run.id}>{runProgressText(run)}</span>
            </td>
            <td>{run.ticket ?? '-'}</td>
            <td>{relativeTime(run.updated_at, props.nowMs)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
