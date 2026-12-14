import type { ReactElement } from 'react';
import type { PhaseTab } from '../lib/phases-of';

export function PhaseTabs(props: {
  phases: PhaseTab[];
  active: string;
  onSelect: (slug: string) => void;
  merged?: Record<string, number>;
}): ReactElement {
  const total = props.phases.reduce((sum, phase) => sum + phase.count, 0);
  const mergedAll = Object.values(props.merged ?? {}).reduce((a, b) => a + b, 0);
  return (
    <div role="tablist" aria-label="Phases" className="phase-row" data-testid="phase-tabs">
      <button
        type="button"
        role="tab"
        className={'pill' + (props.merged !== undefined && total > 0 && mergedAll === total ? ' done' : '')}
        data-testid="phase-tab-all"
        aria-selected={props.active === 'all' ? 'true' : 'false'}
        aria-pressed={props.active === 'all'}
        onClick={() => props.onSelect('all')}
      >
        All ({total})
      </button>
      {props.phases.map((phase) => {
        const done = props.merged?.[phase.slug];
        return (
          <button
            key={phase.slug}
            type="button"
            role="tab"
            className={'pill' + (done !== undefined && done === phase.count ? ' done' : '')}
            data-testid={'phase-tab-' + phase.slug}
            data-merged={done !== undefined ? `${done}/${phase.count}` : undefined}
            title={done !== undefined ? `${done} of ${phase.count} merged` : undefined}
            aria-selected={props.active === phase.slug ? 'true' : 'false'}
            aria-pressed={props.active === phase.slug}
            onClick={() => props.onSelect(phase.slug)}
          >
            {phase.label} ({phase.count})
          </button>
        );
      })}
    </div>
  );
}
