import type { ReactElement } from 'react';
import type { Account, Profile, Session } from '../api/types';
import { capacityRows, windowColor } from '../lib/capacity';
import { formatClock, percent } from '../lib/format';
import { Link } from './link';

export function CapacityPopover(props: {
  accounts: Account[];
  profiles: Profile[];
  sessions: Session[];
  onClose: () => void;
}): ReactElement {
  const rows = capacityRows(props.accounts, props.profiles, props.sessions);
  return (
    <div className="pop" id="capacity-pop" role="dialog" aria-label="Capacity" data-testid="capacity-pop">
      <div className="row">
        <b>Capacity</b>
        <span className="sp" />
        <span className="muted" style={{ fontSize: 12 }}>Sessions open now, busiest usage window</span>
      </div>
      {rows.length === 0 ? (
        <p className="muted" data-testid="capacity-empty">No accounts connected yet.</p>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          {rows.map((r) => (
            <div key={r.account.id} data-testid={'capacity-row-' + r.account.id}>
              <div className="row">
                <b style={{ fontWeight: 500 }}>{r.account.label}</b>
                <span className="sp" />
                <span className="mono">{r.open}/{r.cap} sessions</span>
              </div>
              <div className="muted" style={{ fontSize: 11 }}>
                {r.windowUsed === null
                  ? 'Usage unknown'
                  : `${r.windowLabel} ${percent(r.windowUsed)}% used${
                      r.resetsAt !== null ? ', resets ' + formatClock(r.resetsAt) : ''
                    }`}
              </div>
              <div className="bar" style={{ marginTop: 3 }}>
                <div
                  className="bar-fill"
                  style={{ width: percent(r.windowUsed ?? 0) + '%', background: windowColor(r.windowUsed ?? 0) }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <Link
        to="/settings/accounts"
        className="btn btn-secondary"
        style={{ alignSelf: 'flex-start' }}
        data-testid="capacity-manage"
        onClick={props.onClose}
      >
        Manage agents
      </Link>
    </div>
  );
}
