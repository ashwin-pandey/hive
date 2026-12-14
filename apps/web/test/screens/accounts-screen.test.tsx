// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { AccountsScreen } from '../../src/screens/accounts-screen';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';

afterEach(() => cleanup());
const open = (fixture: 'running' | 'empty', extra: Record<string, unknown> = {}) =>
  renderScreen(<AccountsScreen />, { fixture, path: '/settings/accounts', extra: extra as never });

describe('AccountsScreen', () => {
  it('shows loading, then coverage, settings, the form and the account list', async () => {
    open('running');
    expect(screen.getByTestId('screen-accounts')).toBeTruthy();
    expect(screen.getByTestId('accounts-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('accounts-list')).toBeTruthy());
    expect(screen.queryByTestId('accounts-loading')).toBeNull();
    expect(screen.getByTestId('account-row-a_4kx9m2')).toBeTruthy();
    expect(screen.getByTestId('account-usage-a_4kx9m2').textContent).toBe('5-hour window 42%');
    expect(screen.getByTestId('roles-coverage').textContent).toContain('Planner, builder and QA are covered');
    expect(screen.getByTestId('roles-coverage').textContent).toContain('Session capacity');
    // Profile editing lives in the expanded account card.
    expect(screen.queryByTestId('profile-row-pf_7bq2zc')).toBeNull();
    await userEvent.click(screen.getByTestId('account-edit-a_4kx9m2'));
    expect(screen.getByTestId('profile-row-pf_7bq2zc')).toBeTruthy();
    expect(screen.getByTestId('profile-row-pf_9c3dxe')).toBeTruthy();
    expect(screen.getByTestId('profile-form-a_4kx9m2')).toBeTruthy();
    // The add-account form opens from Connect account.
    expect(screen.queryByTestId('account-form')).toBeNull();
    await userEvent.click(screen.getByTestId('connect-account'));
    expect(screen.getByTestId('account-form')).toBeTruthy();
  });
  it('keeps settings and the strict rules on the Rules tab', async () => {
    open('running');
    await waitFor(() => expect(screen.getByTestId('accounts-list')).toBeTruthy());
    await userEvent.click(screen.getByTestId('agents-tab-rules'));
    expect((screen.getByTestId('setting-global-max-parallel') as HTMLInputElement).value).toBe('4');
    expect(screen.getByTestId('rules-permissions').textContent).toContain('Strict');
    expect(screen.getByTestId('rules-qa')).toBeTruthy();
    expect(screen.queryByTestId('accounts-list')).toBeNull();
  });
  it('shows the empty text, the add form and all roles missing on a fresh install', async () => {
    open('empty');
    await waitFor(() => expect(screen.getByTestId('accounts-empty').textContent).toBe('No accounts yet. Add one to start a run.'));
    expect(screen.queryByTestId('connect-drawer')).toBeNull();
    await userEvent.click(screen.getByTestId('connect-account'));
    expect(screen.getByTestId('connect-drawer')).toBeTruthy();
    expect(screen.getByTestId('account-form')).toBeTruthy();
    await userEvent.click(screen.getByTestId('connect-close'));
    expect(screen.queryByTestId('connect-drawer')).toBeNull();
    expect(screen.getByTestId('roles-coverage').textContent).toContain('Missing roles: Planner, Builder, QA');
  });
  it('shows an error block whose retry reloads', async () => {
    let n = 0;
    const accounts = fixtureBody('running', 'listAccounts');
    open('running', { 'GET /v1/accounts?limit=200': () => (++n === 1 ? problem(500, 'internal', 'Accounts store down') : { status: 200, body: accounts }) });
    await waitFor(() => expect(screen.getByTestId('accounts-error').textContent).toContain('Accounts store down'));
    await userEvent.click(screen.getByTestId('accounts-error-retry'));
    await waitFor(() => expect(screen.getByTestId('accounts-list')).toBeTruthy());
  });
  it('a created account appears in the list and the hint is shown', async () => {
    const created = { ...fixtureBody('running', 'listAccounts').items[0], id: 'a_new123', label: 'second', config_dir: '/Users/me/.orch/accounts/a_new123' };
    open('empty', { 'POST /v1/accounts': { status: 201, body: created } });
    await waitFor(() => expect(screen.getByTestId('accounts-empty')).toBeTruthy());
    await userEvent.click(screen.getByTestId('connect-account'));
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-row-a_new123')).toBeTruthy());
    expect(screen.getByTestId('account-login-hint').textContent).toContain('/Users/me/.orch/accounts/a_new123');
    expect(screen.queryByTestId('accounts-empty')).toBeNull();
  });
  it('loads the profiles of every account', async () => {
    const view = open('running');
    await waitFor(() => expect(screen.getByTestId('accounts-list')).toBeTruthy());
    expect(view.fake.calls.map((c) => c.url)).toContain('/v1/accounts/a_4kx9m2/profiles?limit=200');
    expect(view.fake.calls.map((c) => c.url)).toContain('/v1/settings');
  });
});
