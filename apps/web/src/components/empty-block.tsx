import type { ReactElement } from 'react';

export function EmptyBlock(props: { text: string; testid: string }): ReactElement {
  return (
    <div className="card muted" data-testid={props.testid}>
      {props.text}
    </div>
  );
}
