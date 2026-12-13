import type { ReactElement } from 'react';
import type { Run } from '../../api/types';
import { Banner } from '../banner';

export function FinalCheckBanner(props: { run: Run; onResume: () => void }): ReactElement | null {
  const { run, onResume } = props;
  if (run.pause_reason !== 'final_check_failed') return null;

  return (
    <Banner tone="sun" testid="banner-final-check">
      {'Final checks failed after 2 fix rounds. Resume to run them again.'}{' '}
      <button type="button" className="btn btn-primary" data-testid="banner-final-check-resume" onClick={onResume}>
        Resume
      </button>
    </Banner>
  );
}
