// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app';
import { renderScreen } from './helpers/render';
import { FakeEventSource } from './helpers/fake-event-source';
import { makeEvent } from './helpers/make-event';

beforeEach(() => {
  FakeEventSource.reset();
  (globalThis as unknown as { EventSource: unknown }).EventSource = FakeEventSource;
});
afterEach(() => cleanup());
const open = (path: string, fixture: 'running' | 'plan-review' | 'empty' | 'limit-banner' = 'running', extra: Record<string, unknown> = {}) =>
  renderScreen(<App />, { fixture, path, extra: extra as never });

describe('App routing', () => {
  it('shows the shell and header with the logo and nav', async () => {
    open('/runs');
    expect(screen.getByTestId('app-shell')).toBeTruthy();
    expect(screen.getByTestId('app-header')).toBeTruthy();
    expect(screen.getByTestId('brand-logo').getAttribute('alt')).toBe('Hive');
    expect(screen.getByTestId('app-topbar')).toBeTruthy();
    expect(screen.queryByText(/Built for/i)).toBeNull();
    expect(screen.getByTestId('banner-region')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('runs-table')).toBeTruthy());
  });
  it('/runs renders the runs list', async () => {
    open('/runs');
    expect(screen.getByTestId('screen-runs')).toBeTruthy();
  });
  it('/ redirects to /runs', async () => {
    open('/');
    await waitFor(() => expect(window.location.pathname).toBe('/runs'));
    expect(screen.getByTestId('screen-runs')).toBeTruthy();
  });
  it('/runs?state=paused passes the filter to the list', async () => {
    const view = open('/runs?state=paused', 'limit-banner');
    await waitFor(() => expect(view.fake.calls.some((c) => c.url.startsWith('/v1/runs?limit=50&offset=0&state=paused'))).toBe(true));
  });
  it('/runs/<id> renders the run detail', async () => {
    open('/runs/r-4kx9m2');
    expect(screen.getByTestId('screen-run')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('run-header')).toBeTruthy());
  });
  it('/runs/<id>?task=...&phase=... passes both to the run detail', async () => {
    open('/runs/r-4kx9m2?task=r-4kx9m2.t3&phase=docs');
    await waitFor(() => expect(screen.getByTestId('task-pane-title').textContent).toBe('t3 Update OpenAPI doc'));
    expect(screen.getByTestId('phase-tab-docs').getAttribute('aria-selected')).toBe('true');
  });
  it('/runs/<id>/plan renders the plan review', async () => {
    open('/runs/r-4kx9m2/plan', 'plan-review');
    expect(screen.getByTestId('screen-plan')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('plan-editor')).toBeTruthy());
  });
  it('/settings/accounts renders the accounts screen', async () => {
    open('/settings/accounts');
    expect(screen.getByTestId('screen-accounts')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('accounts-list')).toBeTruthy());
  });
  it('an unknown path renders the not-found screen', () => {
    open('/nope');
    expect(screen.getByTestId('screen-not-found')).toBeTruthy();
    expect(screen.getByTestId('not-found-home').getAttribute('href')).toBe('/runs');
  });
  it('the header nav switches screens without a reload', async () => {
    open('/runs');
    await act(async () => { screen.getByTestId('nav-accounts').click(); });
    expect(window.location.pathname).toBe('/settings/accounts');
    expect(screen.getByTestId('screen-accounts')).toBeTruthy();
  });
});

describe('App connection and banners', () => {
  it('opens the event stream after boot and shows Live once it opens', async () => {
    open('/runs');
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    expect(FakeEventSource.instances[0]?.url).toBe('/v1/events/stream?after=40');
    act(() => FakeEventSource.instances[0]?.emitOpen());
    expect(screen.getByTestId('conn-status').textContent).toBe('Live');
  });
  it('shows Offline when the boot fails', async () => {
    open('/runs', 'running', { 'GET /v1/events?limit=1': { status: 500, body: { code: 'internal', detail: 'x', status: 500, type: 't', title: 't', retryable: false, request_id: 'r' } } });
    await waitFor(() => expect(screen.getByTestId('conn-status').textContent).toBe('Offline'));
  });
  it('shows the GitHub banner and status text when github is not signed in', async () => {
    open('/runs', 'running', { 'GET /v1/github/status': { status: 200, body: { ok: false, message: 'not logged in', checked_at: '2026-12-13T09:00:00.000Z' } } });
    await waitFor(() => expect(screen.getByTestId('banner-gh')).toBeTruthy());
    expect(screen.getByTestId('gh-status').textContent).toBe('GitHub not signed in');
  });
  it('an error event from the stream appears as a dismissible notice', async () => {
    open('/runs');
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    act(() => FakeEventSource.instances[0]?.emitRow(makeEvent({ id: 50, kind: 'error', payload: { code: 'x', message: 'Merge worker crashed', scope: 'engine' } })));
    expect(screen.getByTestId('notice-50').textContent).toContain('Merge worker crashed');
    expect(screen.getByTestId('notices')).toBeTruthy();
  });
});
