// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { RunDetailScreen } from '../../src/screens/run-detail-screen';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

afterEach(() => cleanup());
const NOW = Date.parse('2026-12-13T10:00:00.000Z');
const empty = (limit = 200) => ({ status: 200, body: { items: [], total: 0, limit, offset: 0 } });
const screenFor = (taskId: string | null = null, phase = 'all', extra: Record<string, unknown> = {}) => (
  <RunDetailScreen runId="r-4kx9m2" taskId={taskId} phase={phase} nowMs={NOW} {...extra} />
);
const path = (q = '') => '/runs/r-4kx9m2' + q;

describe('RunDetailScreen: running run', () => {
  it('shows loading, then header, phase tabs and task table', async () => {
    renderScreen(screenFor(), { fixture: 'running', path: path() });
    expect(screen.getByTestId('screen-run')).toBeTruthy();
    expect(screen.getByTestId('run-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('run-header')).toBeTruthy());
    expect(screen.queryByTestId('run-loading')).toBeNull();
    expect(screen.getByTestId('run-goal').textContent).toBe('Add pagination to the tickets endpoint');
    expect(screen.getByTestId('run-state').textContent).toBe('Running');
    expect(screen.getByTestId('run-budget').textContent).toBe('3 of 22 sessions');
    expect(screen.getByTestId('phase-tab-all').textContent).toBe('All (4)');
    expect(screen.getByTestId('phase-tab-backend').textContent).toBe('Backend (2)');
    expect(screen.getByTestId('task-row-r-4kx9m2.t1')).toBeTruthy();
    expect(screen.getByTestId('task-row-r-4kx9m2.t4')).toBeTruthy();
    expect(screen.getByTestId('task-pane-empty')).toBeTruthy();
  });
  it('has no banners for a healthy run', async () => {
    renderScreen(screenFor(), { fixture: 'running', path: path() });
    await waitFor(() => expect(screen.getByTestId('run-header')).toBeTruthy());
    for (const id of ['banner-needs-you', 'banner-limit', 'banner-budget', 'banner-final-check', 'banner-awaiting-plan']) expect(screen.queryByTestId(id)).toBeNull();
  });
  it('filters the table by the phase prop', async () => {
    renderScreen(screenFor(null, 'docs'), { fixture: 'running', path: path('?phase=docs') });
    await waitFor(() => expect(screen.getByTestId('task-table')).toBeTruthy());
    expect(screen.queryByTestId('task-row-r-4kx9m2.t1')).toBeNull();
    expect(screen.getByTestId('task-row-r-4kx9m2.t3')).toBeTruthy();
    expect(screen.getByTestId('phase-tab-docs').getAttribute('aria-selected')).toBe('true');
  });
  it('shows the selected task in the pane with its checks', async () => {
    renderScreen(screenFor('r-4kx9m2.t1'), { fixture: 'running', path: path('?task=r-4kx9m2.t1') });
    await waitFor(() => expect(screen.getByTestId('task-pane-title').textContent).toBe('t1 Add page and limit parsing'));
    await waitFor(() => expect(screen.getByTestId('check-status-1').textContent).toBe('Pass'));
    expect(screen.getByTestId('task-row-r-4kx9m2.t1').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('task-findings-empty')).toBeTruthy();
    expect(screen.getByTestId('memory-note-1')).toBeTruthy();
  });
  it('selecting a task puts it in the URL, keeping the phase', async () => {
    renderScreen(screenFor(null, 'backend'), { fixture: 'running', path: path('?phase=backend') });
    await waitFor(() => expect(screen.getByTestId('task-table')).toBeTruthy());
    await userEvent.click(screen.getByTestId('task-select-r-4kx9m2.t2'));
    expect(window.location.pathname).toBe('/runs/r-4kx9m2');
    const q = new URLSearchParams(window.location.search);
    expect(q.get('task')).toBe('r-4kx9m2.t2');
    expect(q.get('phase')).toBe('backend');
  });
  it('picking a phase tab puts it in the URL, keeping the task; All removes it', async () => {
    renderScreen(screenFor('r-4kx9m2.t1'), { fixture: 'running', path: path('?task=r-4kx9m2.t1') });
    await waitFor(() => expect(screen.getByTestId('task-table')).toBeTruthy());
    await userEvent.click(screen.getByTestId('phase-tab-tests'));
    let q = new URLSearchParams(window.location.search);
    expect([q.get('task'), q.get('phase')]).toEqual(['r-4kx9m2.t1', 'tests']);
    await userEvent.click(screen.getByTestId('phase-tab-all'));
    q = new URLSearchParams(window.location.search);
    expect([q.get('task'), q.get('phase')]).toEqual(['r-4kx9m2.t1', null]);
  });
  it('pause posts and the header shows the new state', async () => {
    const run = fixtureBody('running', 'getRun');
    const view = renderScreen(screenFor(), { fixture: 'running', path: path(), extra: { 'POST /v1/runs/r-4kx9m2/pause': { status: 200, body: { ...run, state: 'paused', pause_reason: 'user' } } } });
    await waitFor(() => expect(screen.getByTestId('run-pause')).toBeTruthy());
    await userEvent.click(screen.getByTestId('run-pause'));
    await waitFor(() => expect(screen.getByTestId('run-state').textContent).toBe('Paused'));
    expect(view.fake.calls.some((c) => c.url === '/v1/runs/r-4kx9m2/pause')).toBe(true);
    expect(screen.getByTestId('run-resume')).toBeTruthy();
  });
  it('cancel confirms, then posts', async () => {
    const run = fixtureBody('running', 'getRun');
    const view = renderScreen(screenFor(), { fixture: 'running', path: path(), extra: { 'POST /v1/runs/r-4kx9m2/cancel': { status: 200, body: { ...run, state: 'cancelled' } } } });
    await waitFor(() => expect(screen.getByTestId('run-cancel')).toBeTruthy());
    await userEvent.click(screen.getByTestId('run-cancel'));
    await userEvent.click(screen.getByTestId('confirm-cancel-run-confirm'));
    await waitFor(() => expect(screen.getByTestId('run-state').textContent).toBe('Cancelled'));
    expect(view.fake.calls.some((c) => c.url === '/v1/runs/r-4kx9m2/cancel')).toBe(true);
  });
  it('a 409 on pause shows the refreshed message', async () => {
    renderScreen(screenFor(), { fixture: 'running', path: path(), extra: { 'POST /v1/runs/r-4kx9m2/pause': problem(409, 'conflict_state', 'x', { current_state: 'paused' }) } });
    await waitFor(() => expect(screen.getByTestId('run-pause')).toBeTruthy());
    await userEvent.click(screen.getByTestId('run-pause'));
    await waitFor(() => expect(screen.getByTestId('run-action-error').textContent).toBe('The run changed state; refreshed.'));
  });
});

describe('RunDetailScreen: needs you, limit, plan', () => {
  it('needs-you: banner with a link to the first task, and the pane shows the failure', async () => {
    renderScreen(screenFor('r-4kx9m2.t2'), { fixture: 'needs-you', path: path('?task=r-4kx9m2.t2') });
    await waitFor(() => expect(screen.getByTestId('banner-needs-you')).toBeTruthy());
    expect(screen.getByTestId('banner-needs-you').textContent).toContain('1 task needs you.');
    expect(screen.getByTestId('banner-needs-you-link').getAttribute('href')).toBe('/runs/r-4kx9m2?task=r-4kx9m2.t2');
    await waitFor(() => expect(screen.getByTestId('task-pane-needs-reason').textContent).toBe('Out of attempts'));
    expect(screen.getByTestId('task-pane-last-failure').textContent).toContain('Unit tests failed');
    await waitFor(() => expect(screen.getByTestId('check-status-9').textContent).toBe('Fail'));
    await waitFor(() => expect(screen.getByTestId('finding-3')).toBeTruthy());
    expect(screen.getByTestId('task-retry')).toBeTruthy();
    expect(screen.getByTestId('task-skip')).toBeTruthy();
  });
  it('limit: banner with a disabled resume before the reset and the wait chip on the task', async () => {
    renderScreen(screenFor(), { fixture: 'limit-banner', path: path() });
    await waitFor(() => expect(screen.getByTestId('banner-limit')).toBeTruthy());
    expect((screen.getByTestId('banner-limit-resume') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('task-wait-r-4kx9m2.t2').textContent).toBe('Waiting for usage limit reset');
    expect(screen.getByTestId('run-pause-reason').textContent).toBe('Usage limit reached');
  });
  it('limit: resume is enabled after the reset and posts resume', async () => {
    const run = fixtureBody('limit-banner', 'getRun');
    const view = renderScreen(screenFor(null, 'all', { nowMs: Date.parse('2026-12-13T13:05:00.000Z') }), {
      fixture: 'limit-banner', path: path(),
      extra: { 'POST /v1/runs/r-4kx9m2/resume': { status: 200, body: { ...run, state: 'running', pause_reason: null } } },
    });
    await waitFor(() => expect(screen.getByTestId('banner-limit-resume')).toBeTruthy());
    const btn = screen.getByTestId('banner-limit-resume') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    await userEvent.click(btn);
    await waitFor(() => expect(view.fake.calls.some((c) => c.url === '/v1/runs/r-4kx9m2/resume')).toBe(true));
    await waitFor(() => expect(screen.getByTestId('run-state').textContent).toBe('Running'));
  });
  it('awaiting approval: plan banner and the empty task table', async () => {
    renderScreen(screenFor(), {
      fixture: 'plan-review', path: path(),
      extra: {
        'GET /v1/runs/r-4kx9m2/tasks?limit=200': empty(), 'GET /v1/runs/r-4kx9m2/sessions?limit=200': empty(), 'GET /v1/runs/r-4kx9m2/memory?limit=200': empty(),
      },
    });
    await waitFor(() => expect(screen.getByTestId('banner-awaiting-plan')).toBeTruthy());
    expect(screen.getByTestId('banner-awaiting-plan-link').getAttribute('href')).toBe('/runs/r-4kx9m2/plan');
    expect(screen.getByTestId('run-plan-link')).toBeTruthy();
    // A run still being planned opens on the Plan tab; the timeline shows the empty task table.
    expect(screen.getByTestId('run-tab-plan').getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(screen.getByTestId('screen-plan')).toBeTruthy());
    await userEvent.click(screen.getByTestId('run-tab-memory'));
    expect(window.location.search).toContain('tab=memory');
  });
  it('awaiting approval: the timeline tab shows the empty task table', async () => {
    renderScreen(<RunDetailScreen runId="r-4kx9m2" taskId={null} phase="all" tab="timeline" nowMs={NOW} />, {
      fixture: 'plan-review', path: path(),
      extra: {
        'GET /v1/runs/r-4kx9m2/tasks?limit=200': empty(), 'GET /v1/runs/r-4kx9m2/sessions?limit=200': empty(), 'GET /v1/runs/r-4kx9m2/memory?limit=200': empty(),
      } as never,
    });
    await waitFor(() => expect(screen.getByTestId('task-table-empty').textContent).toBe('No tasks yet. Approve the plan to create them.'));
  });
  it('budget pause: banner with a resume that posts', async () => {
    const run = fixtureBody('running', 'getRun');
    const view = renderScreen(screenFor(), {
      fixture: 'running', path: path(),
      extra: {
        'GET /v1/runs/r-4kx9m2': { status: 200, body: { ...run, state: 'paused', pause_reason: 'budget', sessions_used: 22 } },
        'POST /v1/runs/r-4kx9m2/resume': { status: 200, body: { ...run, state: 'running' } },
      },
    });
    await waitFor(() => expect(screen.getByTestId('banner-budget').textContent).toContain('Session budget used (22 of 22). Resume adds 10 sessions.'));
    await userEvent.click(screen.getByTestId('banner-budget-resume'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.url === '/v1/runs/r-4kx9m2/resume')).toBe(true));
  });
  it('final check pause: banner with resume', async () => {
    const run = fixtureBody('running', 'getRun');
    renderScreen(screenFor(), { fixture: 'running', path: path(), extra: { 'GET /v1/runs/r-4kx9m2': { status: 200, body: { ...run, state: 'paused', pause_reason: 'final_check_failed' } } } });
    await waitFor(() => expect(screen.getByTestId('banner-final-check')).toBeTruthy());
    expect(screen.getByTestId('banner-final-check-resume')).toBeTruthy();
  });
});

describe('RunDetailScreen: errors', () => {
  it('404 shows run-not-found with a link back to the runs list', async () => {
    renderScreen(screenFor(), { fixture: 'running', path: path(), extra: { 'GET /v1/runs/r-4kx9m2': problem(404, 'not_found', 'Run not found') } });
    await waitFor(() => expect(screen.getByTestId('run-not-found')).toBeTruthy());
    expect(screen.getByTestId('run-not-found').querySelector('a')?.getAttribute('href')).toBe('/runs');
  });
  it('another failure shows run-error with a retry that reloads', async () => {
    let n = 0;
    const run = fixtureBody('running', 'getRun');
    renderScreen(screenFor(), { fixture: 'running', path: path(), extra: { 'GET /v1/runs/r-4kx9m2': () => (++n === 1 ? problem(500, 'internal', 'Database is down') : { status: 200, body: run }) } });
    await waitFor(() => expect(screen.getByTestId('run-error').textContent).toContain('Database is down'));
    await userEvent.click(screen.getByTestId('run-error-retry'));
    await waitFor(() => expect(screen.getByTestId('run-header')).toBeTruthy());
  });
  it('a failing check or finding load shows the section error but keeps the screen', async () => {
    renderScreen(screenFor('r-4kx9m2.t1'), { fixture: 'running', path: path('?task=r-4kx9m2.t1'), extra: { 'GET /v1/tasks/r-4kx9m2.t1/checks?limit=200': problem(500, 'internal', 'x') } });
    await waitFor(() => expect(screen.getByTestId('task-checks-error')).toBeTruthy());
    expect(screen.getByTestId('run-header')).toBeTruthy();
  });
});
