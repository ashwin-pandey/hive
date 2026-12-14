import type { ReactElement } from 'react';
import { useRoute } from '../router';
import logoUrl from '../assets/hive-logo.svg';
import { Link } from './link';

function RunsIcon(): ReactElement {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />
    </svg>
  );
}

function AgentsIcon(): ReactElement {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="20" height="8" x="2" y="2" rx="2" />
      <rect width="20" height="8" x="2" y="14" rx="2" />
      <line x1="6" x2="6.01" y1="6" y2="6" />
      <line x1="6" x2="6.01" y1="18" y2="18" />
    </svg>
  );
}

function SettingsIcon(): ReactElement {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <line x1="4" x2="20" y1="7" y2="7" />
      <line x1="4" x2="20" y1="17" y2="17" />
      <circle cx="9" cy="7" r="2.5" />
      <circle cx="15" cy="17" r="2.5" />
    </svg>
  );
}

/** The left sidebar: brand and the top-level destinations. */
export function Header(): ReactElement {
  const route = useRoute();
  const onAgents = route.name === 'accounts';
  const onSettings = route.name === 'settings';
  return (
    <aside className="nav" data-testid="app-header" aria-label="Main">
      <Link to="/runs" className="brand" aria-label="Hive, go to runs">
        <img data-testid="brand-logo" src={logoUrl} alt="Hive" width="32" height="32" />
        Hive
      </Link>
      <Link to="/runs" className="nb" data-testid="nav-runs" aria-current={onAgents || onSettings ? undefined : 'page'}>
        <RunsIcon />
        Runs
      </Link>
      <Link
        to="/settings/accounts"
        className="nb"
        data-testid="nav-accounts"
        aria-current={onAgents ? 'page' : undefined}
      >
        <AgentsIcon />
        Agents
      </Link>
      <Link to="/settings" className="nb" data-testid="nav-settings" aria-current={onSettings ? 'page' : undefined}>
        <SettingsIcon />
        Settings
      </Link>
    </aside>
  );
}
