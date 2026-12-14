import type { ReactElement } from 'react';
import type { Run } from '../api/types';

export type RunsView = 'all' | 'active' | 'needs' | 'done';

const VIEWS: Array<[RunsView, string]> = [
  ['all', 'All'],
  ['active', 'Active'],
  ['needs', 'Needs you'],
  ['done', 'Done'],
];

/** Whether a run belongs in a view group. */
export function inView(run: Run, view: RunsView): boolean {
  switch (view) {
    case 'all':
      return true;
    case 'active':
      return ['planning', 'awaiting_approval', 'running', 'finishing'].includes(run.state);
    case 'needs':
      return run.task_counts.needs_you > 0 || run.state === 'paused' || run.state === 'awaiting_approval';
    case 'done':
      return ['done', 'failed', 'cancelled'].includes(run.state);
  }
}

export function RunsFilter(props: { value: RunsView; onChange: (value: RunsView) => void }): ReactElement {
  return (
    <div className="filters" role="group" aria-label="Filter runs" data-testid="runs-filter">
      {VIEWS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className="pill"
          aria-pressed={props.value === key}
          data-testid={'runs-filter-' + key}
          onClick={() => props.onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
