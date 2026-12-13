import type { ReactElement } from 'react';
import type { Run } from '../../api/types';
import { Banner } from '../banner';
import { Link } from '../link';

export function AwaitingPlanBanner(props: { run: Run }): ReactElement | null {
  const { run } = props;
  let text: string;
  if (run.state === 'planning') {
    text = 'The planner is working on a plan.';
  } else if (run.state === 'awaiting_approval') {
    text = 'A plan is ready for your review.';
  } else {
    return null;
  }
  return (
    <Banner tone="blue" testid="banner-awaiting-plan">
      {text}{' '}
      <Link to={'/runs/' + run.id + '/plan'} data-testid="banner-awaiting-plan-link">
        Open plan
      </Link>
    </Banner>
  );
}
