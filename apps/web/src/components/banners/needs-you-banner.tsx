import type { ReactElement } from 'react';
import type { Run, Task } from '../../api/types';
import { Banner } from '../banner';
import { Link } from '../link';

export function NeedsYouBanner(props: { run: Run; tasks: Task[] }): ReactElement | null {
  const { run, tasks } = props;
  const n = run.task_counts.needs_you;
  if (n === 0) return null;

  let first: Task | undefined;
  for (const t of tasks) {
    if (t.state !== 'needs_you') continue;
    if (first === undefined || t.n < first.n) first = t;
  }

  const text = n === 1 ? '1 task needs you.' : `${n} tasks need you.`;

  return (
    <Banner tone="rust" testid="banner-needs-you">
      {text}
      {first !== undefined ? (
        <>
          {' '}
          <Link to={'/runs/' + run.id + '?task=' + first.id} data-testid="banner-needs-you-link">
            Show
          </Link>
        </>
      ) : null}
    </Banner>
  );
}
