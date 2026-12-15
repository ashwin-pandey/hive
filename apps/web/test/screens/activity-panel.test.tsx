// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActivityPanel } from '../../src/components/activity-panel';
import { renderScreen } from '../helpers/render';
import { fixtureBody } from '../helpers/fixtures';

afterEach(() => cleanup());
const run = { ...fixtureBody('running', 'listRuns').items[0], state: 'planning' } as never;
const base = { id: 's_aaaaaaaa', run_id: 'r-1', task_id: null, profile_id: 'pf_1', role: 'planner', state: 'running', outcome: null, exit_reason: null, result_status: null, verdict: null, attempt: 1, pid: 1, provider_session_id: null, model_used: 'claude-sonnet-5-5', log_path: null, started_at: '2026-12-14T10:00:00.000Z', ended_at: null, tokens_in: 0, tokens_out: 0 };
const tailOf = (events: unknown[]) => events.map((event) => JSON.stringify({ ts: 1, event })).join('\n');
const props = { run, tasks: [], accounts: [], profiles: [], nowMs: Date.parse('2026-12-14T10:00:30.000Z') };

describe('ActivityPanel', () => {
  it('says it is waiting for the planner when there is no session yet', () => {
    renderScreen(<ActivityPanel {...props} sessions={[]} />, { fixture: 'running' });
    expect(screen.getByTestId('activity-empty').textContent).toContain('Waiting for the planner');
  });
  it('lists the running session with its model and elapsed time, and shows its live feed', async () => {
    renderScreen(<ActivityPanel {...props} sessions={[base as never]} />, { fixture: 'running', extra: {
      'GET /v1/sessions/s_aaaaaaaa?tail_lines=120': { status: 200, body: { ...base, log_tail: tailOf([{ type: 'tool_use', name: 'Read', input_preview: 'README.md' }, { type: 'text', text: 'Looking at the repo' }]) } },
    } });
    const row = screen.getByTestId('activity-session-s_aaaaaaaa');
    expect(row.textContent).toContain('Planner');
    expect(row.textContent).toContain('Running');
    expect(row.textContent).toContain('claude-sonnet-5-5');
    expect(row.textContent).toContain('30s');
    await waitFor(() => expect(screen.getByTestId('activity-feed').textContent).toContain('Using Read: README.md'));
    expect(screen.getByTestId('activity-feed').textContent).toContain('Looking at the repo');
  });
  it('shows why a finished session failed', async () => {
    const failed = { ...base, state: 'closed', outcome: 'failed', ended_at: '2026-12-14T10:00:01.000Z' };
    renderScreen(<ActivityPanel {...props} sessions={[failed as never]} />, { fixture: 'running', extra: {
      'GET /v1/sessions/s_aaaaaaaa?tail_lines=120': { status: 200, body: { ...failed, log_tail: tailOf([{ type: 'result', is_error: true, subtype: 'success', result_text: 'Not logged in' }]) } },
    } });
    await waitFor(() => expect(screen.getByTestId('activity-feed').textContent).toContain('Failed: Not logged in'));
    expect(screen.getByTestId('activity-session-s_aaaaaaaa').textContent).toContain('failed');
  });
});
