// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { Header } from '../../src/components/header';
import { AppShell } from '../../src/components/app-shell';
import type { Conn } from '../../src/state/types';

afterEach(() => cleanup());
const gh = (ok: boolean) => ({ ok, message: 'm', checked_at: '2026-12-13T09:00:00.000Z' });

describe('Header', () => {
  it('shows the SolarSquare logo, both nav links and the status texts', () => {
    render(<Header conn="live" github={gh(true)} />);
    expect(screen.getByTestId('app-header').tagName).toBe('HEADER');
    const logo = screen.getByTestId('brand-logo');
    expect(logo.getAttribute('src')).toBe('/solarsquare-logo.svg');
    expect(logo.getAttribute('alt')).toBe('SolarSquare');
    expect(logo.getAttribute('height')).toBe('24');
    expect(screen.getByTestId('nav-runs').getAttribute('href')).toBe('/runs');
    expect(screen.getByTestId('nav-accounts').getAttribute('href')).toBe('/settings/accounts');
    expect(screen.getByTestId('conn-status').textContent).toBe('Live');
    expect(screen.getByTestId('gh-status').textContent).toBe('GitHub ready');
  });
  it('maps every connection value to its text', () => {
    const texts: Array<[Conn, string]> = [['idle', 'Connecting'], ['loading', 'Connecting'], ['live', 'Live'], ['reconnecting', 'Reconnecting'], ['offline', 'Offline']];
    for (const [conn, text] of texts) {
      const view = render(<Header conn={conn} github={null} />);
      expect(screen.getByTestId('conn-status').textContent).toBe(text);
      view.unmount();
    }
  });
  it('shows GitHub not signed in when github is not ok', () => {
    render(<Header conn="live" github={gh(false)} />);
    expect(screen.getByTestId('gh-status').textContent).toBe('GitHub not signed in');
  });
  it('omits gh-status while github is unknown', () => {
    render(<Header conn="live" github={null} />);
    expect(screen.queryByTestId('gh-status')).toBeNull();
  });
  it('nav links navigate without a reload', async () => {
    window.history.replaceState({}, '', '/runs');
    render(<Header conn="live" github={null} />);
    await userEvent.click(screen.getByTestId('nav-accounts'));
    expect(window.location.pathname).toBe('/settings/accounts');
  });
});

describe('AppShell', () => {
  it('wraps its children', () => {
    render(<AppShell><p data-testid="inner">hi</p></AppShell>);
    expect(screen.getByTestId('app-shell').contains(screen.getByTestId('inner'))).toBe(true);
  });
});
