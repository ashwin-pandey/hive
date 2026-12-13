import type { ReactElement } from 'react';
import type { Tone } from '../lib/tone';

export function StatusBadge(props: { tone: Tone; label: string }): ReactElement {
  return (
    <span className="badge" data-tone={props.tone} data-testid="status-badge">
      <span className="badge-dot" aria-hidden="true"></span>
      {props.label}
    </span>
  );
}
