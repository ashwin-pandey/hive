import { useState } from 'react';
import { Loader } from './loader';
import type { ReactElement } from 'react';
import type { Account, GithubStatus, Profile, Session } from '../api/types';
import type { Route } from '../router';
import type { Conn } from '../state/types';
import { capacityRows } from '../lib/capacity';
import { CapacityPopover } from './capacity-popover';
import { Link } from './link';

const CONN_TEXT: Record<Conn, string> = {
  idle: 'Connecting',
  loading: 'Connecting',
  live: 'Live',
  reconnecting: 'Reconnecting',
  offline: 'Offline',
};

function Crumbs(props: { route: Route }): ReactElement {
  const { route } = props;
  if (route.name === 'run' || route.name === 'plan') {
    return (
      <nav className="crumbs" aria-label="Breadcrumb" data-testid="crumbs">
        <Link to="/runs">Runs</Link>
        <span>/</span>
        <b className="mono">{route.runId}</b>
      </nav>
    );
  }
  const title = route.name === 'accounts' ? 'Agents' : route.name === 'settings' ? 'Settings' : route.name === 'not_found' ? 'Not found' : 'Runs';
  return (
    <nav className="crumbs" aria-label="Breadcrumb" data-testid="crumbs">
      <b>{title}</b>
    </nav>
  );
}

export function Topbar(props: {
  route: Route;
  conn: Conn;
  github: GithubStatus | null;
  accounts: Account[];
  profiles: Profile[];
  sessions: Session[];
}): ReactElement {
  const { route, conn, github, accounts, profiles, sessions } = props;
  const [open, setOpen] = useState(false);
  const rows = capacityRows(accounts, profiles, sessions);
  const used = rows.reduce((s, r) => s + r.open, 0);
  const max = rows.reduce((s, r) => s + r.cap, 0);
  const limited = accounts.some((a) => a.rate_status === 'rejected');
  return (
    <>
      <div className="top" data-testid="app-topbar">
        <Crumbs route={route} />
        <span className="sp" />
        <span className="live" data-state={conn} data-testid="conn-status" title="Live updates connection">
          <i />
          {CONN_TEXT[conn]}
          <Loader active={conn === 'reconnecting'} size={20} label="Reconnecting" />
        </span>
        {github !== null ? (
          <span className="gh" data-ok={String(github.ok)} data-testid="gh-status">
            {github.ok ? 'GitHub ready' : 'GitHub not signed in'}
          </span>
        ) : null}
        <button
          type="button"
          className="capbtn"
          data-testid="capacity-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls="capacity-pop"
          onClick={() => setOpen((v) => !v)}
        >
          <i className="dot" style={{ background: limited ? 'var(--rust)' : 'var(--sun)' }} />
          <b>Capacity</b>
          <span className="mono muted">
            {used}/{max}
          </span>
        </button>
        <Link to="/runs" className="btn btn-blue" data-testid="new-run">
          New run
        </Link>
      </div>
      {open ? (
        <CapacityPopover accounts={accounts} profiles={profiles} sessions={sessions} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
