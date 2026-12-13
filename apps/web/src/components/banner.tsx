import type { ReactElement, ReactNode } from 'react';

export function Banner(props: {
  tone: 'sun' | 'rust' | 'blue';
  children?: ReactNode;
  testid: string;
}): ReactElement {
  const role = props.tone === 'rust' ? 'alert' : 'status';
  return (
    <div className="banner" data-tone={props.tone} data-testid={props.testid} role={role}>
      {props.children}
    </div>
  );
}
