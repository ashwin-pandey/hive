// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunHeader } from '../../src/components/run-header';
import { ApiError } from '../../src/api/api-error';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { Run } from '../../src/api/types';

afterEach(() => cleanup());
const base = stateFromFixture('running').runs['r-4kx9m2']!;
const ok = () => Promise.resolve();
const props = (run: Run, over: Record<string, unknown> = {}) => ({ run, onPause: ok, onResume: ok, onCancel: ok, ...over });

describe('RunHeader content', () => {
  it('shows goal, repo, branch, ticket, state and budget', () => {
    render(<RunHeader {...props(base)} />);
    expect(screen.getByTestId('run-goal').textContent).toBe('Add pagination to the tickets endpoint');
    expect(screen.getByTestId('run-repo').textContent).toBe('solarsquare/itt-api');
    expect(screen.getByTestId('run-branch').textContent).toBe('orch/r-4kx9m2/run');
    expect(screen.getByTestId('run-branch').className).toContain('mono');
    expect(screen.getByTestId('run-ticket').textContent).toBe('ITT-412');
    expect(screen.getByTestId('run-state').textContent).toBe('Running');
    expect(screen.getByTestId('run-budget').textContent).toBe('3 of 22 sessions');
  });
  it('says No budget yet and hides ticket and pr link when absent', () => {
    render(<RunHeader {...props({ ...base, session_budget: null, ticket: null })} />);
    expect(screen.getByTestId('run-budget').textContent).toBe('No budget yet');
    expect(screen.queryByTestId('run-ticket')).toBeNull();
    expect(screen.queryByTestId('run-pr-link')).toBeNull();
  });
  it('links to the pull request when there is one', () => {
    render(<RunHeader {...props({ ...base, state: 'done', pr_url: 'https://github.com/o/r/pull/7' })} />);
    expect(screen.getByTestId('run-pr-link').getAttribute('href')).toBe('https://github.com/o/r/pull/7');
  });
  it('shows the pause reason text when paused', () => {
    const reasons: Array<[Run['pause_reason'], string]> = [['user', 'Paused by you'], ['budget', 'Session budget used'], ['limit', 'Usage limit reached'], ['final_check_failed', 'Final checks failed']];
    for (const [reason, text] of reasons) {
      const view = render(<RunHeader {...props({ ...base, state: 'paused', pause_reason: reason })} />);
      expect(screen.getByTestId('run-pause-reason').textContent).toBe(text);
      view.unmount();
    }
  });
  it('has no pause reason text while running', () => {
    render(<RunHeader {...props(base)} />);
    expect(screen.queryByTestId('run-pause-reason')).toBeNull();
  });
});

describe('RunHeader buttons by state', () => {
  const has = (run: Run) => ['run-pause', 'run-resume', 'run-cancel', 'run-plan-link'].filter((id) => screen.queryByTestId(id) !== null);
  it('running: pause and cancel', () => {
    render(<RunHeader {...props(base)} />);
    expect(has(base)).toEqual(['run-pause', 'run-cancel']);
  });
  it('paused: resume and cancel', () => {
    render(<RunHeader {...props({ ...base, state: 'paused', pause_reason: 'user' })} />);
    expect(has(base)).toEqual(['run-resume', 'run-cancel']);
  });
  it('awaiting_approval and planning: plan link and cancel', () => {
    for (const state of ['awaiting_approval', 'planning'] as const) {
      const view = render(<RunHeader {...props({ ...base, state })} />);
      expect(has(base)).toEqual(['run-cancel', 'run-plan-link']);
      expect(screen.getByTestId('run-plan-link').getAttribute('href')).toBe('/runs/r-4kx9m2/plan');
      view.unmount();
    }
  });
  it('terminal states have no action buttons', () => {
    for (const state of ['done', 'failed', 'cancelled'] as const) {
      const view = render(<RunHeader {...props({ ...base, state })} />);
      expect(has(base)).toEqual([]);
      view.unmount();
    }
  });
});

describe('RunHeader actions', () => {
  it('calls onPause and onResume', async () => {
    const onPause = vi.fn(ok);
    const onResume = vi.fn(ok);
    const { rerender } = render(<RunHeader {...props(base, { onPause, onResume })} />);
    await userEvent.click(screen.getByTestId('run-pause'));
    expect(onPause).toHaveBeenCalledTimes(1);
    rerender(<RunHeader {...props({ ...base, state: 'paused', pause_reason: 'user' }, { onPause, onResume })} />);
    await userEvent.click(screen.getByTestId('run-resume'));
    expect(onResume).toHaveBeenCalledTimes(1);
  });
  it('cancel asks for confirmation first', async () => {
    const onCancel = vi.fn(ok);
    render(<RunHeader {...props(base, { onCancel })} />);
    expect(screen.queryByTestId('confirm-cancel-run')).toBeNull();
    await userEvent.click(screen.getByTestId('run-cancel'));
    expect(screen.getByTestId('confirm-cancel-run')).toBeTruthy();
    await userEvent.click(screen.getByTestId('confirm-cancel-run-cancel'));
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByTestId('confirm-cancel-run')).toBeNull();
    await userEvent.click(screen.getByTestId('run-cancel'));
    await userEvent.click(screen.getByTestId('confirm-cancel-run-confirm'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('confirm-cancel-run')).toBeNull());
  });
  it('shows the conflict message for a 409 conflict_state and calls onConflict', async () => {
    const onConflict = vi.fn();
    const err = new ApiError({ type: 't', title: 'c', status: 409, code: 'conflict_state', detail: 'Run is not running', retryable: false, request_id: 'r' });
    render(<RunHeader {...props(base, { onPause: () => Promise.reject(err), onConflict })} />);
    await userEvent.click(screen.getByTestId('run-pause'));
    await waitFor(() => expect(screen.getByTestId('run-action-error').textContent).toBe('The run changed state; refreshed.'));
    expect(onConflict).toHaveBeenCalledTimes(1);
  });
  it('shows the error message for any other failure', async () => {
    render(<RunHeader {...props(base, { onPause: () => Promise.reject(new Error('boom')) })} />);
    await userEvent.click(screen.getByTestId('run-pause'));
    await waitFor(() => expect(screen.getByTestId('run-action-error').textContent).toBe('boom'));
    expect(screen.getByTestId('run-action-error').getAttribute('role')).toBe('alert');
  });
});
