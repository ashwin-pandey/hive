import type { ReactElement } from 'react';
import type { PhaseTab } from '../lib/phases-of';

export function PhaseTabs(props: { phases: PhaseTab[]; active: string; onSelect: (slug: string) => void }): ReactElement {
  const total = props.phases.reduce((sum, phase) => sum + phase.count, 0);
  return (
    <div role="tablist" className="tabs" data-testid="phase-tabs">
      <button
        type="button"
        role="tab"
        className="tab"
        data-testid="phase-tab-all"
        aria-selected={props.active === 'all' ? 'true' : 'false'}
        onClick={() => props.onSelect('all')}
      >
        All ({total})
      </button>
      {props.phases.map((phase) => (
        <button
          key={phase.slug}
          type="button"
          role="tab"
          className="tab"
          data-testid={'phase-tab-' + phase.slug}
          aria-selected={props.active === phase.slug ? 'true' : 'false'}
          onClick={() => props.onSelect(phase.slug)}
        >
          {phase.label} ({phase.count})
        </button>
      ))}
    </div>
  );
}
