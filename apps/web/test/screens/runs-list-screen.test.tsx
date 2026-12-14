// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { RunsListScreen } from '../../src/screens/runs-list-screen';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

afterEach(() => cleanup());

describe('RunsListScreen', () => {
  it('shows the loading block first, then the runs table', async () => {
    renderScreen(<RunsListScreen stateFilter={null} />, { fixture: 'running' });
    expect(screen.getByTestId('screen-runs')).toBeTruthy();
    expect(screen.getByTestId('runs-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('runs-table')).toBeTruthy());
    expect(screen.queryByTestId('runs-loading')).toBeNull();
    expect(screen.getByTestId('run-link-r-4kx9m2').textContent).toBe('Add pagination to the tickets endpoint');
    expect(screen.getByTestId('run-progress-r-4kx9m2').textContent).toBe('1 of 4 tasks');
  });
  it('shows the empty block and a disabled start form on a fresh install', async () => {
    renderScreen(<RunsListScreen stateFilter={null} />, { fixture: 'empty' });
    await waitFor(() => expect(screen.getByTestId('runs-empty').textContent).toBe('No runs yet. Start one above.'));
    expect(screen.getByTestId('start-run-form')).toBeTruthy();
    expect(screen.getByTestId('start-run-disabled-hint').textContent).toContain('Add an account first');
    expect(screen.queryByTestId('runs-table')).toBeNull();
  });
  it('shows the needs-you chip on a run with a task that needs you', async () => {
    renderScreen(<RunsListScreen stateFilter={null} />, { fixture: 'needs-you' });
    await waitFor(() => expect(screen.getByTestId('run-needs-you-r-4kx9m2')).toBeTruthy());
  });
  it('shows an error block with a retry that reloads', async () => {
    let n = 0;
    const body = fixtureBody('running', 'listRuns');
    renderScreen(<RunsListScreen stateFilter={null} />, {
      fixture: 'running',
      extra: { 'GET /v1/runs?limit=50&offset=0': () => (++n === 1 ? problem(500, 'internal', 'Database is down') : { status: 200, body }) },
    });
    await waitFor(() => expect(screen.getByTestId('runs-error').textContent).toContain('Database is down'));
    await userEvent.click(screen.getByTestId('runs-error-retry'));
    await waitFor(() => expect(screen.getByTestId('runs-table')).toBeTruthy());
  });
  it('asks for the filtered list when a state filter is set', async () => {
    const body = fixtureBody('limit-banner', 'listRuns');
    const view = renderScreen(<RunsListScreen stateFilter="paused" />, {
      fixture: 'limit-banner', path: '/runs?state=paused',
      extra: { 'GET /v1/runs?limit=50&offset=0&state=paused': { status: 200, body } },
    });
    await waitFor(() => expect(screen.getByTestId('run-state-r-4kx9m2').textContent).toBe('Paused'));
    expect(view.fake.calls.some((c) => c.url === '/v1/runs?limit=50&offset=0&state=paused')).toBe(true);
    expect(screen.getByTestId('runs-state-filter').textContent).toContain('Paused');
  });
  it('clearing the state chip goes back to /runs', async () => {
    const body = fixtureBody('limit-banner', 'listRuns');
    renderScreen(<RunsListScreen stateFilter="paused" />, {
      fixture: 'limit-banner', path: '/runs?state=paused',
      extra: { 'GET /v1/runs?limit=50&offset=0&state=paused': { status: 200, body } },
    });
    await waitFor(() => expect(screen.getByTestId('runs-table')).toBeTruthy());
    await userEvent.click(screen.getByTestId('runs-state-filter-clear'));
    expect(window.location.pathname + window.location.search).toBe('/runs');
  });
  it('the view pills filter the loaded runs without a request', async () => {
    const view = renderScreen(<RunsListScreen stateFilter={null} />, { fixture: 'running' });
    await waitFor(() => expect(screen.getByTestId('runs-table')).toBeTruthy());
    const before = view.fake.calls.length;
    await userEvent.click(screen.getByTestId('runs-filter-done'));
    expect(screen.queryByTestId('run-row-r-4kx9m2')).toBeNull();
    await userEvent.click(screen.getByTestId('runs-filter-active'));
    expect(screen.getByTestId('run-row-r-4kx9m2')).toBeTruthy();
    expect(view.fake.calls.length).toBe(before);
  });
  it('load more fetches the next page by offset and appends the runs', async () => {
    const first = fixtureBody('running', 'listRuns');
    const run = first.items[0];
    const second = { ...run, id: 'r-bbbbbb', goal: 'Second run' };
    const view = renderScreen(<RunsListScreen stateFilter={null} />, {
      fixture: 'running',
      extra: {
        'GET /v1/runs?limit=50&offset=0': { status: 200, body: { items: [run], total: 2, limit: 50, offset: 0 } },
        'GET /v1/runs?limit=50&offset=1': { status: 200, body: { items: [second], total: 2, limit: 50, offset: 1 } },
      },
    });
    await waitFor(() => expect(screen.getByTestId('runs-load-more')).toBeTruthy());
    await userEvent.click(screen.getByTestId('runs-load-more'));
    await waitFor(() => expect(screen.getByTestId('run-link-r-bbbbbb').textContent).toBe('Second run'));
    expect(screen.queryByTestId('runs-load-more')).toBeNull();
    expect(view.fake.calls.some((c) => c.url === '/v1/runs?limit=50&offset=1')).toBe(true);
  });
  it('has no load-more button when everything is loaded', async () => {
    renderScreen(<RunsListScreen stateFilter={null} />, { fixture: 'running' });
    await waitFor(() => expect(screen.getByTestId('runs-table')).toBeTruthy());
    expect(screen.queryByTestId('runs-load-more')).toBeNull();
  });
});
