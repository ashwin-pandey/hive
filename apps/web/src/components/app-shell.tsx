import type { ReactElement, ReactNode } from 'react';

export function AppShell(props: { children?: ReactNode }): ReactElement {
  return (
    <div data-testid="app-shell" style={{ maxWidth: 1200, margin: '0 auto', padding: 16 }}>
      {props.children}
    </div>
  );
}
