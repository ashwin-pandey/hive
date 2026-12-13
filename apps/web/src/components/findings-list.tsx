import type { ReactElement } from 'react';
import type { Finding } from '../api/types';
import { severityBadge } from '../lib/severity-badge';
import { StatusBadge } from './status-badge';

function locationOf(finding: Finding): string {
  if (finding.file === null) return '(no file)';
  if (finding.line !== null) return `${finding.file}:${finding.line}`;
  return finding.file;
}

export function FindingsList(props: { findings: Finding[] | undefined }): ReactElement {
  let body: ReactElement;
  if (props.findings === undefined) {
    body = <p data-testid="task-findings-loading">Loading findings...</p>;
  } else if (props.findings.length === 0) {
    body = <p data-testid="task-findings-empty">No findings.</p>;
  } else {
    body = (
      <ul>
        {props.findings.map((finding) => (
          <li key={finding.id} data-testid={'finding-' + finding.id}>
            <StatusBadge {...severityBadge(finding.severity)} />{' '}
            <span className="mono">{locationOf(finding)}</span>{' '}
            <span>{finding.reason}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section data-testid="task-findings" className="stack">
      <h3>Findings</h3>
      {body}
    </section>
  );
}
