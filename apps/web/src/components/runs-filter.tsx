import type { ReactElement } from 'react';
import type { RunState } from '../api/types';
import { runBadge } from '../lib/run-badge';

const STATES: RunState[] = [
  'planning',
  'awaiting_approval',
  'running',
  'paused',
  'finishing',
  'done',
  'failed',
  'cancelled',
];

export function RunsFilter(props: { value: RunState | null; onChange: (value: RunState | null) => void }): ReactElement {
  return (
    <div className="field">
      <label htmlFor="runs-filter-state">State</label>
      <select
        id="runs-filter-state"
        data-testid="runs-filter-state"
        className="input"
        value={props.value ?? ''}
        onChange={(event) => {
          const value = event.target.value;
          props.onChange(value === '' ? null : (value as RunState));
        }}
      >
        <option value="">All</option>
        {STATES.map((state) => (
          <option key={state} value={state}>
            {runBadge(state).label}
          </option>
        ))}
      </select>
    </div>
  );
}
