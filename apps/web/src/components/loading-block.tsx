import type { ReactElement } from 'react';

export function LoadingBlock(props: { testid: string }): ReactElement {
  return (
    <div className="card muted" role="status" data-testid={props.testid}>
      Loading...
    </div>
  );
}
