// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { AccountRow } from '../../src/components/account-row';
import { AccountsList } from '../../src/components/accounts-list';
import { formatClock } from '../../src/lib/format';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const NOW = Date.parse('2026-12-13T10:00:00.000Z');
const running = stateFromFixture('running');
const limited = stateFromFixture('limit-banner');
const acct = running.accounts['a_4kx9m2']!;
const expand = () => userEvent.click(screen.getByTestId('account-edit-a_4kx9m2'));
const rowOf = (a = acct) => renderScreen(<AccountRow account={a} nowMs={NOW} />, { fixture: 'running', extra: { 'PATCH /v1/accounts/a_4kx9m2': { status: 200, body: { ...a, state: 'disabled' } }, 'DELETE /v1/accounts/a_4kx9m2': { status: 204 } } });

describe('AccountRow', () => {
  it('shows label, provider and a state badge', () => {
    rowOf();
    expect(screen.getByTestId('account-row-a_4kx9m2')).toBeTruthy();
    expect(screen.getByTestId('account-label-a_4kx9m2').textContent).toBe('work');
    expect(screen.getByTestId('account-row-a_4kx9m2').textContent).toContain('Claude Code');
    expect(screen.getByTestId('account-row-a_4kx9m2').textContent).toContain('Connected');
  });
  it('shows the 5-hour usage as a rounded percent with a leaf bar below 70%', () => {
    rowOf();
    expect(screen.getByTestId('account-usage-a_4kx9m2').textContent).toBe('5-hour window 42%');
    const bar = screen.getByTestId('account-usage-bar-a_4kx9m2');
    expect(bar.getAttribute('data-tone')).toBe('leaf');
    expect(bar.querySelector('.bar-fill')?.getAttribute('style')).toContain('42%');
  });
  it('colours the bar sun from 70% and rust from 90%', () => {
    const view = rowOf({ ...acct, five_hour_utilization: 0.75 });
    expect(screen.getByTestId('account-usage-bar-a_4kx9m2').getAttribute('data-tone')).toBe('sun');
    view.unmount();
    rowOf({ ...acct, five_hour_utilization: 0.9 });
    expect(screen.getByTestId('account-usage-bar-a_4kx9m2').getAttribute('data-tone')).toBe('rust');
  });
  it('shows Usage unknown and no bar for null utilization', () => {
    rowOf({ ...acct, five_hour_utilization: null });
    expect(screen.getByTestId('account-usage-a_4kx9m2').textContent).toBe('Usage unknown');
    expect(screen.queryByTestId('account-usage-bar-a_4kx9m2')).toBeNull();
  });
  it('shows a limit chip only while limit_until is in the future', () => {
    const lim = limited.accounts['a_4kx9m2']!;
    const view = rowOf(lim);
    expect(screen.getByTestId('account-limit-a_4kx9m2').textContent).toBe(`Limit until ${formatClock('2026-12-13T13:00:00.000Z')}`);
    view.unmount();
    rowOf({ ...lim, limit_until: '2026-12-13T09:00:00.000Z' });
    expect(screen.queryByTestId('account-limit-a_4kx9m2')).toBeNull();
  });
  it('toggle patches connected to disabled and disabled to connected', async () => {
    const view = rowOf();
    await expand();
    expect(screen.getByTestId('account-toggle-a_4kx9m2').textContent).toBe('Disable');
    await userEvent.click(screen.getByTestId('account-toggle-a_4kx9m2'));
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ state: 'disabled' }));
    view.unmount();
    const v2 = rowOf({ ...acct, state: 'disabled' });
    await expand();
    expect(screen.getByTestId('account-toggle-a_4kx9m2').textContent).toBe('Enable');
    await userEvent.click(screen.getByTestId('account-toggle-a_4kx9m2'));
    await waitFor(() => expect(v2.fake.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ state: 'connected' }));
  });
  it('delete asks for confirmation before calling the endpoint', async () => {
    const view = rowOf();
    await expand();
    await userEvent.click(screen.getByTestId('account-delete-a_4kx9m2'));
    expect(screen.getByTestId('confirm-delete-account')).toBeTruthy();
    expect(view.fake.calls.some((c) => c.method === 'DELETE')).toBe(false);
    await userEvent.click(screen.getByTestId('confirm-delete-account-confirm'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'DELETE' && c.url === '/v1/accounts/a_4kx9m2')).toBe(true));
  });
  it('cancelling the dialog deletes nothing', async () => {
    const view = rowOf();
    await expand();
    await userEvent.click(screen.getByTestId('account-delete-a_4kx9m2'));
    await userEvent.click(screen.getByTestId('confirm-delete-account-cancel'));
    expect(view.fake.calls.some((c) => c.method === 'DELETE')).toBe(false);
  });
  it('a 409 on delete says to remove the profiles first', async () => {
    renderScreen(<AccountRow account={acct} nowMs={NOW} />, { fixture: 'running', extra: { 'DELETE /v1/accounts/a_4kx9m2': problem(409, 'conflict_state', 'has profiles') } });
    await expand();
    await userEvent.click(screen.getByTestId('account-delete-a_4kx9m2'));
    await userEvent.click(screen.getByTestId('confirm-delete-account-confirm'));
    await waitFor(() => expect(screen.getByTestId('account-error-a_4kx9m2').textContent).toBe('Remove its profiles first'));
  });
});

describe('AccountsList', () => {
  it('renders each account with its profiles and a profile form once expanded', async () => {
    renderScreen(<AccountsList accounts={Object.values(running.accounts)} profiles={Object.values(running.profiles)} settings={running.settings} nowMs={NOW} />, { fixture: 'running' });
    expect(screen.getByTestId('accounts-list')).toBeTruthy();
    expect(screen.getByTestId('account-row-a_4kx9m2')).toBeTruthy();
    expect(screen.queryByTestId('profiles-a_4kx9m2')).toBeNull();
    await expand();
    expect(screen.getByTestId('profiles-a_4kx9m2')).toBeTruthy();
    expect(screen.getByTestId('profile-row-pf_7bq2zc')).toBeTruthy();
    expect(screen.getByTestId('profile-form-a_4kx9m2')).toBeTruthy();
  });
  it('renders an empty list container for no accounts', () => {
    renderScreen(<AccountsList accounts={[]} profiles={[]} settings={null} nowMs={NOW} />, { fixture: 'empty' });
    expect(screen.getByTestId('accounts-list').children).toHaveLength(0);
  });
});

describe('AccountRow custom command', () => {
  it('shows the command, and saves a new one with a patch', async () => {
    const view = renderScreen(<AccountRow account={{ ...acct, command: 'claude-work' }} nowMs={NOW} />, { fixture: 'running', extra: { 'PATCH /v1/accounts/a_4kx9m2': { status: 200, body: { ...acct, command: 'claude' } } } });
    expect(screen.getByTestId('account-command-a_4kx9m2').textContent).toContain('claude-work');
    await userEvent.click(screen.getByTestId('account-edit-a_4kx9m2'));
    const input = screen.getByTestId('account-command-input-a_4kx9m2') as HTMLInputElement;
    expect(input.value).toBe('claude-work');
    await userEvent.clear(input);
    await userEvent.type(input, 'claude');
    await userEvent.click(screen.getByTestId('account-command-save-a_4kx9m2'));
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ command: 'claude' }));
  });
  it('refuses an invalid command locally', async () => {
    const view = renderScreen(<AccountRow account={acct} nowMs={NOW} />, { fixture: 'running' });
    await userEvent.click(screen.getByTestId('account-edit-a_4kx9m2'));
    await userEvent.type(screen.getByTestId('account-command-input-a_4kx9m2'), 'a b');
    await userEvent.click(screen.getByTestId('account-command-save-a_4kx9m2'));
    expect(screen.getByTestId('account-command-error-a_4kx9m2')).toBeTruthy();
    expect(view.fake.calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
});
