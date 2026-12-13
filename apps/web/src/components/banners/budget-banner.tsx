import type { ReactElement } from 'react';
import type { Run } from '../../api/types';
import { Banner } from '../banner';

export function BudgetBanner(props: { run: Run; onResume: () => void }): ReactElement | null {
  const { run, onResume } = props;
  if (run.state !== 'paused' || run.pause_reason !== 'budget') return null;

  const budget = run.session_budget ?? 0;

  return (
    <Banner tone="sun" testid="banner-budget">
      {`Session budget used (${run.sessions_used} of ${budget}). Resume adds 10 sessions.`}{' '}
      <button type="button" className="btn btn-primary" data-testid="banner-budget-resume" onClick={onResume}>
        Resume
      </button>
    </Banner>
  );
}
