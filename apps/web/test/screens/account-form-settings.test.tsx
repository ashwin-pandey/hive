// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountForm } from '../../src/components/account-form';
import { SettingsPanel } from '../../src/components/settings-panel';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const created = { ...fixtureBody('running', 'listAccounts').items[0], id: 'a_new123', label: 'second', provider: 'fake', config_dir: '/Users/me/.orch/accounts/a_new123' };

describe('AccountForm', () => {
  it('has labelled fields and a submit button', () => {
    renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running' });
    expect(screen.getByTestId('account-form')).toBeTruthy();
    expect(screen.getByLabelText('Label')).toBe(screen.getByTestId('account-label'));
    expect((screen.getByTestId('account-label') as HTMLInputElement).required).toBe(true);
    expect(screen.getByTestId('account-provider-claude_code').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('account-provider-fake').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('account-max-sessions')).toBeTruthy();
    expect(screen.getByTestId('account-submit')).toBeTruthy();
    expect(screen.queryByTestId('account-login-hint')).toBeNull();
  });
  it('posts the account, calls onCreated and shows the login hint with the config dir', async () => {
    const onCreated = vi.fn();
    const view = renderScreen(<AccountForm onCreated={onCreated} />, { fixture: 'running', extra: { 'POST /v1/accounts': { status: 201, body: { ...created, provider: 'claude_code' } } } });
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    fireEvent.change(screen.getByTestId('account-max-sessions'), { target: { value: '5' } });
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-login-hint')).toBeTruthy());
    expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ provider: 'claude_code', label: 'second', max_sessions_per_5h: 5 });
    expect(screen.getByTestId('account-login-hint').textContent).toContain('CLAUDE_CONFIG_DIR=/Users/me/.orch/accounts/a_new123 claude');
    expect(screen.getByTestId('account-login-hint').textContent).toContain('once and log in');
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect((screen.getByTestId('account-label') as HTMLInputElement).value).toBe('');
  });
  it('omits max_sessions_per_5h when the field is empty', async () => {
    const view = renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: { 'POST /v1/accounts': { status: 201, body: created } } });
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(true));
    expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ provider: 'claude_code', label: 'second' });
  });
  it('rejects a max sessions value below 1 without calling the server', async () => {
    const view = renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running' });
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    fireEvent.change(screen.getByTestId('account-max-sessions'), { target: { value: '0' } });
    await userEvent.click(screen.getByTestId('account-submit'));
    expect(screen.getByTestId('account-form-error').textContent).toBe('Max sessions must be a whole number of 1 or more');
    expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(false);
  });
  it('shows the server detail on failure', async () => {
    renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: { 'POST /v1/accounts': problem(409, 'conflict_state', 'Label already used') } });
    await userEvent.type(screen.getByTestId('account-label'), 'work');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-form-error').textContent).toBe('Label already used'));
    expect(screen.getByTestId('account-form-error').getAttribute('role')).toBe('alert');
  });
});

describe('SettingsPanel', () => {
  const settings = stateFromFixture('running').settings!;
  const ok = (over: object) => ({ 'PUT /v1/settings': { status: 200, body: { ...settings, ...over } } });
  it('shows the current values', () => {
    renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running' });
    expect(screen.getByTestId('settings-panel')).toBeTruthy();
    expect((screen.getByTestId('setting-global-max-parallel') as HTMLInputElement).value).toBe('4');
    expect((screen.getByTestId('setting-pause-on-limit') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByLabelText('Global max parallel sessions')).toBe(screen.getByTestId('setting-global-max-parallel'));
  });
  it('saves the max parallel value on blur', async () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running', extra: ok({ global_max_parallel: 8 }) });
    const input = screen.getByTestId('setting-global-max-parallel');
    fireEvent.change(input, { target: { value: '8' } });
    expect(view.fake.calls.some((c) => c.method === 'PUT')).toBe(false);
    fireEvent.blur(input);
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PUT')?.body).toEqual({ global_max_parallel: 8 }));
  });
  it('does not save an unchanged value', () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running' });
    fireEvent.blur(screen.getByTestId('setting-global-max-parallel'));
    expect(view.fake.calls.some((c) => c.method === 'PUT')).toBe(false);
  });
  it('rejects values outside 1 to 32 or not whole numbers, with a message and no request', () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running' });
    const input = screen.getByTestId('setting-global-max-parallel');
    for (const bad of ['0', '33', '2.5', '']) {
      fireEvent.change(input, { target: { value: bad } });
      fireEvent.blur(input);
      expect(screen.getByTestId('settings-error').textContent).toBe('Enter a whole number from 1 to 32');
    }
    expect(view.fake.calls.some((c) => c.method === 'PUT')).toBe(false);
  });
  it('accepts the boundaries 1 and 32', async () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running', extra: ok({ global_max_parallel: 32 }) });
    fireEvent.change(screen.getByTestId('setting-global-max-parallel'), { target: { value: '32' } });
    fireEvent.blur(screen.getByTestId('setting-global-max-parallel'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'PUT')).toBe(true));
  });
  it('saves the pause-on-limit checkbox on change', async () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running', extra: ok({ pause_run_on_limit: true }) });
    await userEvent.click(screen.getByTestId('setting-pause-on-limit'));
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PUT')?.body).toEqual({ pause_run_on_limit: true }));
  });
  it('shows the commit identity and saves the name and email on blur', async () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running', extra: ok({ git_user_name: 'ashwin-pandey', git_user_email: 'ashwin@example.com' }) });
    expect((screen.getByTestId('setting-git-user-name') as HTMLInputElement).value).toBe(settings.git_user_name);
    expect(screen.getByLabelText('Git user name')).toBe(screen.getByTestId('setting-git-user-name'));
    expect(screen.getByLabelText('Git user email')).toBe(screen.getByTestId('setting-git-user-email'));
    fireEvent.change(screen.getByTestId('setting-git-user-name'), { target: { value: '  ashwin-pandey ' } });
    fireEvent.blur(screen.getByTestId('setting-git-user-name'));
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PUT')?.body).toEqual({ git_user_name: 'ashwin-pandey' }));
    fireEvent.change(screen.getByTestId('setting-git-user-email'), { target: { value: 'ashwin@example.com' } });
    fireEvent.blur(screen.getByTestId('setting-git-user-email'));
    await waitFor(() => expect(view.fake.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toContainEqual({ git_user_email: 'ashwin@example.com' }));
  });
  it('rejects an empty name or an invalid email with a message and no request', () => {
    const view = renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running' });
    fireEvent.change(screen.getByTestId('setting-git-user-name'), { target: { value: '   ' } });
    fireEvent.blur(screen.getByTestId('setting-git-user-name'));
    expect(screen.getByTestId('settings-error').textContent).toBe('Enter the name to commit with');
    fireEvent.change(screen.getByTestId('setting-git-user-email'), { target: { value: 'not-an-email' } });
    fireEvent.blur(screen.getByTestId('setting-git-user-email'));
    expect(screen.getByTestId('settings-error').textContent).toBe('Enter a valid email address to commit with');
    expect(view.fake.calls.some((c) => c.method === 'PUT')).toBe(false);
  });
  it('shows the server detail when saving fails', async () => {
    renderScreen(<SettingsPanel settings={settings} />, { fixture: 'running', extra: { 'PUT /v1/settings': problem(422, 'validation_failed', 'global_max_parallel out of range') } });
    fireEvent.change(screen.getByTestId('setting-global-max-parallel'), { target: { value: '9' } });
    fireEvent.blur(screen.getByTestId('setting-global-max-parallel'));
    await waitFor(() => expect(screen.getByTestId('settings-error').textContent).toBe('global_max_parallel out of range'));
  });
});

describe('AccountForm custom command', () => {
  it('sends an optional command for claude_code and shows it in the login hint', async () => {
    const withCmd = { ...created, provider: 'claude_code', command: 'claude-work' };
    const view = renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: { 'POST /v1/accounts': { status: 201, body: withCmd } } });
    await userEvent.type(screen.getByTestId('account-label'), 'personal');
    await userEvent.type(screen.getByTestId('account-command'), 'claude-work');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-login-hint')).toBeTruthy());
    expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ provider: 'claude_code', label: 'personal', command: 'claude-work' });
    expect(screen.getByTestId('account-login-hint').textContent).toContain('claude-work');
  });
  it('rejects a command with spaces without calling the API; hides the field for fake', async () => {
    const view = renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running' });
    await userEvent.type(screen.getByTestId('account-label'), 'x');
    await userEvent.type(screen.getByTestId('account-command'), 'claude --bad');
    await userEvent.click(screen.getByTestId('account-submit'));
    expect(screen.getByTestId('account-form-error').textContent).toContain('single executable');
    expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(false);
    await userEvent.click(screen.getByTestId('account-provider-fake'));
    expect(screen.queryByTestId('account-command')).toBeNull();
  });
});


describe('AccountForm providers', () => {
  it('offers Claude, Gemini (Antigravity), ChatGPT (Codex) and the fake provider', () => {
    renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running' });
    expect(screen.getByTestId('account-provider-claude_code').textContent).toBe('Claude');
    expect(screen.getByTestId('account-provider-antigravity').textContent).toBe('Gemini (Antigravity)');
    expect(screen.getByTestId('account-provider-codex').textContent).toBe('ChatGPT (Codex)');
    expect(screen.getByTestId('account-provider-fake').textContent).toBe('Fake (testing)');
  });
  for (const [provider, label, hint] of [
    ['antigravity', 'Antigravity command', 'HOME=/Users/me/.orch/accounts/a_new123/antigravity agy login'],
    ['codex', 'Codex command', 'CODEX_HOME=/Users/me/.orch/accounts/a_new123/codex codex login'],
  ] as const) {
    it(`${provider}: posts the provider, labels the command field and shows its own login command`, async () => {
      const body = { ...created, provider, config_dir: `/Users/me/.orch/accounts/a_new123/${provider}` };
      const view = renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: { 'POST /v1/accounts': { status: 201, body } } });
      await userEvent.click(screen.getByTestId(`account-provider-${provider}`));
      expect(screen.getByText(new RegExp(label))).toBeTruthy();
      expect((screen.getByTestId('account-command') as HTMLInputElement).placeholder).toBe(provider === 'codex' ? 'codex' : 'agy');
      await userEvent.type(screen.getByTestId('account-label'), 'second');
      await userEvent.click(screen.getByTestId('account-submit'));
      await waitFor(() => expect(screen.getByTestId('account-login-hint')).toBeTruthy());
      expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ provider, label: 'second' });
      expect(screen.getByTestId('account-login-hint').textContent).toContain(hint);
    });
  }
  it('a custom command replaces the default in the login command', async () => {
    const body = { ...created, provider: 'codex', command: 'codex-work', config_dir: '/x/codex' };
    renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: { 'POST /v1/accounts': { status: 201, body } } });
    await userEvent.click(screen.getByTestId('account-provider-codex'));
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    await userEvent.type(screen.getByTestId('account-command'), 'codex-work');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-login-hint').textContent).toContain('CODEX_HOME=/x/codex codex-work login'));
  });
  it('the fake provider has no command field and no login hint', async () => {
    renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: { 'POST /v1/accounts': { status: 201, body: created } } });
    await userEvent.click(screen.getByTestId('account-provider-fake'));
    expect(screen.queryByTestId('account-command')).toBeNull();
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-label')).toBeTruthy());
    expect(screen.queryByTestId('account-login-hint')).toBeNull();
  });
});

describe('AccountForm custom command validation', () => {
  it('shows the reason the server gives when a command is refused', async () => {
    renderScreen(<AccountForm onCreated={() => undefined} />, { fixture: 'running', extra: {
      'POST /v1/accounts': problem(422, 'validation_failed', 'The request is invalid.', { fields: [{ field: 'command', message: 'nope is not an executable on PATH and not an alias in your shell (/bin/zsh).' }] }),
    } });
    await userEvent.type(screen.getByTestId('account-label'), 'second');
    await userEvent.type(screen.getByTestId('account-command'), 'nope');
    await userEvent.click(screen.getByTestId('account-submit'));
    await waitFor(() => expect(screen.getByTestId('account-form-error').textContent).toContain('not an alias in your shell'));
  });
});
