import { useState } from 'react';
import type { ReactElement } from 'react';

export function Notices(props: { notices: Array<{ id: number; text: string; run_id: string | null }> }): ReactElement | null {
  const [dismissed, setDismissed] = useState<Set<number>>(() => new Set());
  const visible = props.notices.filter((n) => !dismissed.has(n.id));
  if (visible.length === 0) return null;

  return (
    <div data-testid="notices" className="stack">
      {visible.map((n) => (
        <div key={n.id} className="banner" data-tone="rust" role="alert" data-testid={'notice-' + n.id}>
          <span>{n.text}</span>
          <button
            type="button"
            className="btn btn-secondary"
            data-testid={'notice-dismiss-' + n.id}
            onClick={() => setDismissed((prev) => new Set(prev).add(n.id))}
          >
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
