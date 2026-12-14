// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { matchRoute, navigate, useRoute } from '../src/router';
import { Link } from '../src/components/link';

afterEach(() => cleanup());

describe('matchRoute', () => {
  it('matches the root as a redirect', () => {
    expect(matchRoute('/')).toEqual({ name: 'redirect' });
  });
  it('matches /runs with and without a valid state filter', () => {
    expect(matchRoute('/runs')).toEqual({ name: 'runs', state: null });
    expect(matchRoute('/runs?state=paused')).toEqual({ name: 'runs', state: 'paused' });
    expect(matchRoute('/runs?state=bogus')).toEqual({ name: 'runs', state: null });
    expect(matchRoute('/runs/')).toEqual({ name: 'runs', state: null });
  });
  it('matches a run with optional task and phase', () => {
    expect(matchRoute('/runs/r-4kx9m2')).toEqual({ name: 'run', runId: 'r-4kx9m2', taskId: null, phase: 'all', tab: null });
    expect(matchRoute('/runs/r-4kx9m2?task=r-4kx9m2.t2&phase=backend')).toEqual({
      name: 'run', runId: 'r-4kx9m2', taskId: 'r-4kx9m2.t2', phase: 'backend', tab: null,
    });
  });
  it('reads a known tab and ignores an unknown one', () => {
    expect(matchRoute('/runs/r-4kx9m2?tab=memory')).toEqual({ name: 'run', runId: 'r-4kx9m2', taskId: null, phase: 'all', tab: 'memory' });
    expect(matchRoute('/runs/r-4kx9m2?tab=nope')).toEqual({ name: 'run', runId: 'r-4kx9m2', taskId: null, phase: 'all', tab: null });
  });
  it('ignores a malformed task id', () => {
    expect(matchRoute('/runs/r-4kx9m2?task=nope')).toEqual({ name: 'run', runId: 'r-4kx9m2', taskId: null, phase: 'all', tab: null });
  });
  it('matches plan and accounts', () => {
    expect(matchRoute('/runs/r-4kx9m2/plan')).toEqual({ name: 'plan', runId: 'r-4kx9m2' });
    expect(matchRoute('/settings/accounts')).toEqual({ name: 'accounts' });
  });
  it('returns not_found for everything else', () => {
    expect(matchRoute('/nope')).toEqual({ name: 'not_found' });
    expect(matchRoute('/runs/abc')).toEqual({ name: 'not_found' });
    expect(matchRoute('/runs/r-4kx9m2/plan/extra')).toEqual({ name: 'not_found' });
    expect(matchRoute('/runs/r-iiiiii')).toEqual({ name: 'not_found' });
  });
});

function Probe() {
  const route = useRoute();
  return <div data-testid="probe">{JSON.stringify(route)}</div>;
}

describe('navigate and useRoute', () => {
  it('pushes the URL and updates subscribers', () => {
    window.history.replaceState({}, '', '/runs');
    render(<Probe />);
    expect(screen.getByTestId('probe').textContent).toContain('"runs"');
    act(() => navigate('/settings/accounts'));
    expect(window.location.pathname).toBe('/settings/accounts');
    expect(screen.getByTestId('probe').textContent).toContain('"accounts"');
  });
  it('replaces instead of pushing when asked', () => {
    window.history.replaceState({}, '', '/runs');
    const before = window.history.length;
    act(() => navigate('/settings/accounts', { replace: true }));
    expect(window.history.length).toBe(before);
    expect(window.location.pathname).toBe('/settings/accounts');
  });
  it('redirects / to /runs with replaceState', () => {
    window.history.replaceState({}, '', '/');
    render(<Probe />);
    expect(window.location.pathname).toBe('/runs');
    expect(screen.getByTestId('probe').textContent).toContain('"runs"');
  });
  it('follows popstate', () => {
    window.history.replaceState({}, '', '/runs');
    render(<Probe />);
    act(() => {
      window.history.pushState({}, '', '/settings/accounts');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByTestId('probe').textContent).toContain('"accounts"');
  });
});

describe('Link', () => {
  it('renders an anchor and navigates without a reload', async () => {
    window.history.replaceState({}, '', '/runs');
    render(<Link to="/settings/accounts" data-testid="lnk">Accounts</Link>);
    const a = screen.getByTestId('lnk');
    expect(a.tagName).toBe('A');
    expect(a.getAttribute('href')).toBe('/settings/accounts');
    await userEvent.click(a);
    expect(window.location.pathname).toBe('/settings/accounts');
  });
  it('leaves modified clicks to the browser', () => {
    window.history.replaceState({}, '', '/runs');
    render(<Link to="/settings/accounts" data-testid="lnk">Accounts</Link>);
    fireEvent.click(screen.getByTestId('lnk'), { ctrlKey: true });
    expect(window.location.pathname).toBe('/runs');
  });
});
