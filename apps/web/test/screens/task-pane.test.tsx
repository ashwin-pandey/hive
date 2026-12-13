// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { TaskPane } from '../../src/components/task-pane';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { Task } from '../../src/api/types';

afterEach(() => cleanup());
const ny = stateFromFixture('needs-you');
const run = ny.runs['r-4kx9m2']!;
const runningState = stateFromFixture('running');

function pane(task: Task | null, fixture: 'needs-you' | 'running' = 'needs-you', extra = {}) {
  const s = fixture === 'needs-you' ? ny : runningState;
  const element = (
    <TaskPane
      task={task} run={run}
      sessions={Object.values(s.sessions).filter((x) => x.task_id === task?.id)}
      checks={task ? s.checks[task.id] : undefined} findings={task ? s.findings[task.id] : undefined}
      notes={s.memory['r-4kx9m2'] ?? []} detailError={false}
    />
  );
  return renderScreen(element, { fixture, extra });
}

describe('TaskPane content', () => {
  it('shows the empty hint when no task is selected', () => {
    pane(null);
    expect(screen.getByTestId('task-pane-empty').textContent).toBe('Select a task to see its checks and log.');
    expect(screen.queryByTestId('task-pane')).toBeNull();
  });
  it('shows title, state, needs-you reason, last failure and description for a needs_you task', () => {
    const t2 = ny.tasks['r-4kx9m2.t2']!;
    pane(t2);
    expect(screen.getByTestId('task-pane-title').textContent).toBe('t2 Paginate the query');
    expect(screen.getByTestId('task-pane-state').textContent).toBe('Needs you');
    expect(screen.getByTestId('task-pane-needs-reason').textContent).toBe('Out of attempts');
    expect(screen.getByTestId('task-pane-last-failure').textContent).toContain('Unit tests failed');
    expect(screen.getByTestId('task-pane-last-failure').className).toContain('mono');
    expect(screen.getByTestId('task-pane-description').textContent).toBe(t2.description);
  });
  it('omits needs-reason and last-failure when there are none', () => {
    pane(runningState.tasks['r-4kx9m2.t2']!, 'running');
    expect(screen.queryByTestId('task-pane-needs-reason')).toBeNull();
    expect(screen.queryByTestId('task-pane-last-failure')).toBeNull();
  });
  it('contains the checks, findings, session log and memory sections', () => {
    pane(ny.tasks['r-4kx9m2.t2']!);
    expect(screen.getByTestId('check-status-9').textContent).toBe('Fail');
    expect(screen.getByTestId('finding-3').textContent).toContain('Offset is not validated');
    expect(screen.getByTestId('task-session-log')).toBeTruthy();
    expect(screen.getByTestId('task-memory')).toBeTruthy();
  });
  it('passes detailError to the checks list', () => {
    renderScreen(<TaskPane task={ny.tasks['r-4kx9m2.t2']!} run={run} sessions={[]} checks={undefined} findings={undefined} notes={[]} detailError />, { fixture: 'needs-you' });
    expect(screen.getByTestId('task-checks-error')).toBeTruthy();
  });
});

describe('TaskPane buttons by state', () => {
  const has = () => ['task-retry', 'task-skip'].filter((id) => screen.queryByTestId(id) !== null);
  it('needs_you: retry and skip', () => {
    pane(ny.tasks['r-4kx9m2.t2']!);
    expect(has()).toEqual(['task-retry', 'task-skip']);
  });
  it('building: skip only', () => {
    pane(runningState.tasks['r-4kx9m2.t2']!, 'running');
    expect(has()).toEqual(['task-skip']);
  });
  it('merged: neither', () => {
    pane(runningState.tasks['r-4kx9m2.t1']!, 'running');
    expect(has()).toEqual([]);
  });
  it('blocked: skip only', () => {
    pane(runningState.tasks['r-4kx9m2.t3']!, 'running');
    expect(has()).toEqual(['task-skip']);
  });
});

describe('TaskPane actions', () => {
  const t2 = ny.tasks['r-4kx9m2.t2']!;
  it('retry posts to the retry endpoint without a body', async () => {
    const view = pane(t2, 'needs-you', { 'POST /v1/tasks/r-4kx9m2.t2/retry': { status: 200, body: { ...t2, state: 'ready', needs_reason: null } } });
    await userEvent.click(screen.getByTestId('task-retry'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'POST' && c.url === '/v1/tasks/r-4kx9m2.t2/retry')).toBe(true));
    expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toBeUndefined();
    expect(screen.queryByTestId('task-action-error')).toBeNull();
  });
  it('retry shows the budget message on 409 budget_exhausted', async () => {
    pane(t2, 'needs-you', { 'POST /v1/tasks/r-4kx9m2.t2/retry': problem(409, 'budget_exhausted', 'budget') });
    await userEvent.click(screen.getByTestId('task-retry'));
    await waitFor(() => expect(screen.getByTestId('task-action-error').textContent).toBe('Run budget used up. Resume the run first.'));
    expect(screen.getByTestId('task-action-error').getAttribute('role')).toBe('alert');
  });
  it('retry shows the problem detail for other errors', async () => {
    pane(t2, 'needs-you', { 'POST /v1/tasks/r-4kx9m2.t2/retry': problem(409, 'conflict_state', 'Task is not in needs_you') });
    await userEvent.click(screen.getByTestId('task-retry'));
    await waitFor(() => expect(screen.getByTestId('task-action-error').textContent).toBe('Task is not in needs_you'));
  });
  it('skip asks for confirmation, then posts', async () => {
    const view = pane(t2, 'needs-you', { 'POST /v1/tasks/r-4kx9m2.t2/skip': { status: 200, body: { ...t2, state: 'skipped' } } });
    await userEvent.click(screen.getByTestId('task-skip'));
    expect(screen.getByTestId('confirm-skip-task')).toBeTruthy();
    expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(false);
    await userEvent.click(screen.getByTestId('confirm-skip-task-confirm'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.url === '/v1/tasks/r-4kx9m2.t2/skip')).toBe(true));
    await waitFor(() => expect(screen.queryByTestId('confirm-skip-task')).toBeNull());
  });
  it('cancelling the skip dialog posts nothing', async () => {
    const view = pane(t2);
    await userEvent.click(screen.getByTestId('task-skip'));
    await userEvent.click(screen.getByTestId('confirm-skip-task-cancel'));
    expect(screen.queryByTestId('confirm-skip-task')).toBeNull();
    expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(false);
  });
});
