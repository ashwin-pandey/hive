// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StartRunForm } from '../../src/components/start-run-form';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const run = fixtureBody('running', 'getRun');
const withAccount = stateFromFixture('running');
const props = (over: Record<string, unknown> = {}) => ({
  accounts: Object.values(withAccount.accounts), profiles: Object.values(withAccount.profiles), github: withAccount.github,
  onCreated: () => undefined, ...over,
});

async function fill(goal = 'Add health endpoint', repo = 'solarsquare/itt-api') {
  await userEvent.type(screen.getByTestId('start-run-repo'), repo);
  await userEvent.type(screen.getByTestId('start-run-goal'), goal);
}

describe('StartRunForm fields', () => {
  it('has the four labelled fields and the submit button', () => {
    renderScreen(<StartRunForm {...props()} />, { fixture: 'running' });
    expect(screen.getByLabelText('Repository (owner/name)')).toBe(screen.getByTestId('start-run-repo'));
    expect((screen.getByTestId('start-run-base') as HTMLInputElement).value).toBe('main');
    expect(screen.getByTestId('start-run-goal').tagName).toBe('TEXTAREA');
    expect((screen.getByTestId('start-run-goal') as HTMLTextAreaElement).required).toBe(true);
    expect(screen.getByTestId('start-run-ticket')).toBeTruthy();
    expect(screen.getByTestId('start-run-submit').textContent).toBe('Start run');
    expect(screen.getByTestId('start-run-repo').getAttribute('pattern')).toBe('^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$');
  });
});

describe('StartRunForm disabled states', () => {
  it('is disabled with a hint and a link when there is no connected account', () => {
    renderScreen(<StartRunForm {...props({ accounts: [], profiles: [] })} />, { fixture: 'empty' });
    expect((screen.getByTestId('start-run-submit') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('start-run-disabled-hint').textContent).toContain('Add an account first');
    expect(screen.getByTestId('start-run-add-account').getAttribute('href')).toBe('/settings/accounts');
  });
  it('is disabled when github is not signed in', () => {
    renderScreen(<StartRunForm {...props({ github: { ok: false, message: 'm', checked_at: 'x' } })} />, { fixture: 'running' });
    expect((screen.getByTestId('start-run-submit') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('start-run-disabled-hint').textContent).toContain('GitHub');
  });
  it('is enabled with a connected account and github ok, with no hint', () => {
    renderScreen(<StartRunForm {...props()} />, { fixture: 'running' });
    expect((screen.getByTestId('start-run-submit') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId('start-run-disabled-hint')).toBeNull();
  });
  it('ignores disabled accounts', () => {
    const disabled = Object.values(withAccount.accounts).map((a) => ({ ...a, state: 'disabled' as const }));
    renderScreen(<StartRunForm {...props({ accounts: disabled })} />, { fixture: 'running' });
    expect(screen.getByTestId('start-run-disabled-hint')).toBeTruthy();
  });
});

describe('StartRunForm repo policy', () => {
  it('shows the ticket-required note after the repo field blurs when the policy requires it', async () => {
    renderScreen(<StartRunForm {...props()} />, {
      fixture: 'running',
      extra: { 'GET /v1/repo-policies/solarsquare/itt-api': { status: 200, body: { repo: 'solarsquare/itt-api', require_ticket: true, test_argv: null, updated_at: null } } },
    });
    await userEvent.type(screen.getByTestId('start-run-repo'), 'solarsquare/itt-api');
    await userEvent.tab();
    await waitFor(() => expect(screen.getByTestId('start-run-ticket-required').textContent).toBe('A ticket is required for this repository'));
    expect((screen.getByTestId('start-run-ticket') as HTMLInputElement).required).toBe(true);
  });
  it('does not look up a policy for an invalid repo', async () => {
    const view = renderScreen(<StartRunForm {...props()} />, { fixture: 'running' });
    await userEvent.type(screen.getByTestId('start-run-repo'), 'not-valid');
    await userEvent.tab();
    expect(view.fake.calls.filter((c) => c.url.includes('repo-policies'))).toHaveLength(0);
    expect(screen.queryByTestId('start-run-ticket-required')).toBeNull();
  });
});

describe('StartRunForm submit', () => {
  it('posts the form with the idempotency key and navigates to the run', async () => {
    window.history.replaceState({}, '', '/runs');
    const onCreated = vi.fn();
    const view = renderScreen(<StartRunForm {...props({ onCreated, newKey: () => 'key-1' })} />, { fixture: 'running', extra: { 'POST /v1/runs': { status: 201, body: run } } });
    await fill();
    await userEvent.type(screen.getByTestId('start-run-ticket'), 'ITT-9');
    await userEvent.click(screen.getByTestId('start-run-submit'));
    await waitFor(() => expect(window.location.pathname).toBe('/runs/r-4kx9m2'));
    const post = view.fake.calls.find((c) => c.method === 'POST')!;
    expect(post.headers['Idempotency-Key']).toBe('key-1');
    expect(post.body).toEqual({ repo: 'solarsquare/itt-api', base_branch: 'main', goal: 'Add health endpoint', ticket: 'ITT-9', preset: 'standard' });
    expect(onCreated).toHaveBeenCalledTimes(1);
  });
  it('omits the ticket when it is empty', async () => {
    const view = renderScreen(<StartRunForm {...props({ newKey: () => 'k' })} />, { fixture: 'running', extra: { 'POST /v1/runs': { status: 201, body: run } } });
    await fill();
    await userEvent.click(screen.getByTestId('start-run-submit'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(true));
    expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ repo: 'solarsquare/itt-api', base_branch: 'main', goal: 'Add health endpoint', preset: 'standard' });
  });
  it('shows problem.detail on failure and reuses the same key on retry', async () => {
    let n = 0;
    const keys: string[] = [];
    const view = renderScreen(<StartRunForm {...props({ newKey: () => 'key-' + (++n) })} />, {
      fixture: 'running',
      extra: { 'POST /v1/runs': (call) => { keys.push(call.headers['Idempotency-Key'] ?? ''); return keys.length === 1 ? problem(503, 'service_unavailable', 'Server busy') : { status: 201, body: run }; } },
    });
    await fill();
    await userEvent.click(screen.getByTestId('start-run-submit'));
    await waitFor(() => expect(screen.getByTestId('start-run-error').textContent).toBe('Server busy'));
    expect(screen.getByTestId('start-run-error').getAttribute('role')).toBe('alert');
    await userEvent.click(screen.getByTestId('start-run-submit'));
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys).toEqual(['key-1', 'key-1']);
    expect(view.fake.calls.filter((c) => c.method === 'POST')).toHaveLength(2);
  });
  it('focuses the ticket field on ticket_required', async () => {
    renderScreen(<StartRunForm {...props({ newKey: () => 'k' })} />, { fixture: 'running', extra: { 'POST /v1/runs': problem(422, 'ticket_required', 'A ticket is required') } });
    await fill();
    await userEvent.click(screen.getByTestId('start-run-submit'));
    await waitFor(() => expect(screen.getByTestId('start-run-error').textContent).toBe('A ticket is required'));
    expect(document.activeElement).toBe(screen.getByTestId('start-run-ticket'));
  });
});

describe('StartRunForm identity and earlier runs', () => {
  const settings = { ...withAccount.settings!, git_user_name: 'ashwin-pandey', git_user_email: 'a@example.com' };
  const gh = { ok: true, message: 'Logged in to github.com account ashwin-pandey (keyring)\n  - Active account: true', checked_at: 'x' };
  it('shows the GitHub account and the commit identity', () => {
    renderScreen(<StartRunForm {...props({ github: gh, settings })} />, { fixture: 'running' });
    const line = screen.getByTestId('start-run-identity').textContent!;
    expect(line).toContain('ashwin-pandey');
    expect(line).toContain('a@example.com');
    expect(screen.queryByTestId('start-run-identity-warning')).toBeNull();
  });
  it('warns when Hive would commit as the default orchestrator identity', () => {
    renderScreen(<StartRunForm {...props({ github: gh, settings: { ...settings, git_user_name: 'orchestrator' } })} />, { fixture: 'running' });
    expect(screen.getByTestId('start-run-identity-warning').textContent).toContain('change it in Settings');
  });
  it('offers earlier runs of the typed repository and starts from the chosen run branch', async () => {
    const earlier = { ...run, id: 'r-aaaaaa', repo: 'acme/app', run_branch: 'orch/r-aaaaaa/run', state: 'done' as const };
    const other = { ...run, id: 'r-bbbbbb', repo: 'acme/other', run_branch: 'orch/r-bbbbbb/run', state: 'done' as const };
    const view = renderScreen(<StartRunForm {...props({ runs: [earlier, other] })} />, { fixture: 'running' });
    expect(screen.queryByTestId('start-run-from-run')).toBeNull();
    await userEvent.type(screen.getByTestId('start-run-repo'), 'acme/app');
    const select = screen.getByTestId('start-run-from-run') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['', 'r-aaaaaa']);
    await userEvent.selectOptions(select, 'r-aaaaaa');
    expect((screen.getByTestId('start-run-base') as HTMLInputElement).value).toBe('orch/r-aaaaaa/run');
    await userEvent.selectOptions(select, '');
    expect((screen.getByTestId('start-run-base') as HTMLInputElement).value).toBe('main');
    expect(view).toBeTruthy();
  });
});
