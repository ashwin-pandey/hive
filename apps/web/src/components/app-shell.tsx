import type { ReactElement, ReactNode } from 'react';

export function AppShell(props: { children?: ReactNode }): ReactElement {
  return <div data-testid="app-shell">{props.children}</div>;
}
