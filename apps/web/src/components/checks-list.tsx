import { useState } from 'react';
import type { ReactElement } from 'react';
import type { CheckResult } from '../api/types';
import { checkBadge } from '../lib/check-badge';
import { StatusBadge } from './status-badge';

export function ChecksList(props: { checks: CheckResult[] | undefined; error: boolean }): ReactElement {
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());

  function toggle(id: number): void {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  let body: ReactElement;
  if (props.error) {
    body = <p role="alert" data-testid="task-checks-error">Could not load checks.</p>;
  } else if (props.checks === undefined) {
    body = <p data-testid="task-checks-loading">Loading checks...</p>;
  } else if (props.checks.length === 0) {
    body = <p data-testid="task-checks-empty">No checks yet.</p>;
  } else {
    body = (
      <ul>
        {props.checks.map((check) => {
          const isOpen = expanded.has(check.id);
          return (
            <li key={check.id} data-testid={'check-' + check.id}>
              <span>{check.label}</span>{' '}
              <span data-testid={'check-status-' + check.id}>
                <StatusBadge {...checkBadge(check.status)} />
              </span>{' '}
              <span>{check.duration_ms} ms</span>{' '}
              <span>attempt {check.attempt}</span>{' '}
              <button
                type="button"
                className="btn btn-secondary"
                data-testid={'check-toggle-' + check.id}
                onClick={() => toggle(check.id)}
              >
                {isOpen ? 'Hide output' : 'Show output'}
              </button>
              {isOpen ? (
                <pre className="pre mono" data-testid={'check-output-' + check.id}>
                  {check.output_tail}
                </pre>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section data-testid="task-checks" className="stack">
      <h3>Checks</h3>
      {body}
    </section>
  );
}
