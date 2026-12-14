// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { Header } from '../../src/components/header';
import { Topbar } from '../../src/components/topbar';
import { matchRoute } from '../../src/router';
import { AppShell } from '../../src/components/app-shell';
import type { Conn } from '../../src/state/types';

afterEach(() => cleanup());
const gh = (ok: boolean) => ({ ok, message: 'm', checked_at: '2026-12-13T09:00:00.000Z' });

const topbar = (conn: Conn, github: ReturnType<typeof gh> | null, path = '/runs') =>
  render(<Topbar route={matchRoute(path)} conn={conn} github={github} accounts={[]} profiles={[]} sessions={[]} />);

describe('Header', () => {
  it('shows the Hive logo and both nav links, and no "Built for" footer', () => {
    window.history.replaceState({}, '', '/runs');
    render(<Header />);
    expect(screen.getByTestId('app-header').tagName).toBe('ASIDE');
    const logo = screen.getByTestId('brand-logo');
    expect(logo.getAttribute('alt')).toBe('Hive');
    expect(logo.getAttribute('src')).toContain('svg');
    expect(screen.getByTestId('nav-runs').getAttribute('href')).toBe('/runs');
    expect(screen.getByTestId('nav-runs').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('nav-accounts').getAttribute('href')).toBe('/settings/accounts');
    expect(screen.getByTestId('nav-accounts').textContent).toBe('Agents');
    expect(screen.getByTestId('app-header').textContent).not.toMatch(/built for|solarsquare/i);
  });
  it('nav links navigate without a reload', async () => {
    window.history.replaceState({}, '', '/runs');
    render(<Header />);
    await userEvent.click(screen.getByTestId('nav-accounts'));
    expect(window.location.pathname).toBe('/settings/accounts');
  });
});

describe('Topbar', () => {
  it('shows the connection and GitHub status texts', () => {
    topbar('live', gh(true));
    expect(screen.getByTestId('conn-status').textContent).toBe('Live');
    expect(screen.getByTestId('gh-status').textContent).toBe('GitHub ready');
  });
  it('maps every connection value to its text', () => {
    const texts: Array<[Conn, string]> = [['idle', 'Connecting'], ['loading', 'Connecting'], ['live', 'Live'], ['reconnecting', 'Reconnecting'], ['offline', 'Offline']];
    for (const [conn, text] of texts) {
      const view = topbar(conn, null);
      expect(screen.getByTestId('conn-status').textContent).toBe(text);
      view.unmount();
    }
  });
  it('shows GitHub not signed in when github is not ok', () => {
    topbar('live', gh(false));
    expect(screen.getByTestId('gh-status').textContent).toBe('GitHub not signed in');
  });
  it('omits gh-status while github is unknown', () => {
    topbar('live', null);
    expect(screen.queryByTestId('gh-status')).toBeNull();
  });
  it('shows breadcrumbs for a run and the capacity popover on demand', async () => {
    topbar('live', null, '/runs/r-4kx9m2');
    expect(screen.getByTestId('crumbs').textContent).toContain('r-4kx9m2');
    expect(screen.queryByTestId('capacity-pop')).toBeNull();
    await userEvent.click(screen.getByTestId('capacity-button'));
    expect(screen.getByTestId('capacity-pop')).toBeTruthy();
    expect(screen.getByTestId('capacity-empty')).toBeTruthy();
  });
});

describe('AppShell', () => {
  it('wraps its children', () => {
    render(<AppShell><p data-testid="inner">hi</p></AppShell>);
    expect(screen.getByTestId('app-shell').contains(screen.getByTestId('inner'))).toBe(true);
  });
});
