import type { ReactElement } from 'react';
import type { PlanDetail, Run } from '../api/types';

export function PlanHeader(props: {
  run: Run;
  detail: PlanDetail;
  onSelectVersion: (version: number) => void;
}): ReactElement {
  const { run, detail, onSelectVersion } = props;
  return (
    <section className="card stack" data-testid="plan-header">
      <h1 data-testid="plan-goal">{run.goal}</h1>
      <label htmlFor="plan-version-select">Plan version</label>
      <select
        id="plan-version-select"
        data-testid="plan-version-select"
        className="input"
        value={String(detail.plan.version)}
        onChange={(e) => onSelectVersion(Number(e.currentTarget.value))}
      >
        {detail.versions.map((v) => (
          <option key={v.id} value={String(v.version)}>
            {`Version ${v.version}`}
            {v.approved_at !== null ? ' (approved)' : ''}
          </option>
        ))}
      </select>
    </section>
  );
}
