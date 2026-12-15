import type { ReactElement } from 'react';
import type { PlanDetail } from '../api/types';

/** The bar above a plan: the reminder, the version switch and the Approve button. */
export function PlanHeader(props: {
  detail: PlanDetail;
  onSelectVersion: (version: number) => void;
  approve?: { enabled: boolean; busy: boolean; onApprove: () => void };
}): ReactElement {
  const { detail, onSelectVersion, approve } = props;
  const latest = Math.max(...detail.versions.map((v) => v.version));
  return (
    <section className="card row" style={{ flexWrap: 'wrap' }} data-testid="plan-header">
      <span className="muted" style={{ flex: '1 1 260px' }}>Nothing is built until you approve. Every task carries its own exit contract.</span>
      <div className="seg" role="group" aria-label="Plan version" data-testid="plan-versions">
        {detail.versions.map((v) => (
          <button
            key={v.id}
            type="button"
            data-testid={'plan-version-' + v.version}
            aria-pressed={v.version === detail.plan.version}
            onClick={() => onSelectVersion(v.version)}
          >
            {`v${v.version}`}{v.version === latest && detail.versions.length > 1 ? ' · latest' : ''}{v.approved_at !== null ? ' · approved' : ''}
          </button>
        ))}
      </div>
      {approve !== undefined ? (
        <button type="button" className="btn blue" data-testid="plan-approve" disabled={!approve.enabled || approve.busy} onClick={approve.onApprove}>
          Approve and start
        </button>
      ) : null}
    </section>
  );
}
