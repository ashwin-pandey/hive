import type { ReactElement } from 'react';
import type { GithubStatus } from '../api/types';
import type { Conn } from '../state/types';
import { Link } from './link';

const CONN_TEXT: Record<Conn, string> = {
  idle: 'Connecting',
  loading: 'Connecting',
  live: 'Live',
  reconnecting: 'Reconnecting',
  offline: 'Offline',
};

export function Header(props: { conn: Conn; github: GithubStatus | null }): ReactElement {
  const { conn, github } = props;
  return (
    <header data-testid="app-header" className="cluster">
      <img data-testid="brand-logo" src="/solarsquare-logo.svg" alt="SolarSquare" height="24" />
      <nav>
        <Link to="/runs" data-testid="nav-runs">
          Runs
        </Link>
        <Link to="/settings/accounts" data-testid="nav-accounts">
          Accounts
        </Link>
      </nav>
      <span data-testid="conn-status">{CONN_TEXT[conn]}</span>
      {github !== null ? (
        <span data-testid="gh-status">{github.ok ? 'GitHub ready' : 'GitHub not signed in'}</span>
      ) : null}
    </header>
  );
}
