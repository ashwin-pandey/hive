// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfilesList } from '../../src/components/profiles-list';
import { ProfileForm } from '../../src/components/profile-form';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const s = stateFromFixture('running');
const profiles = Object.values(s.profiles);
const settings = s.settings!;
const A = 'a_4kx9m2';

describe('ProfilesList', () => {
  it('renders an editable row per profile: label, model select, role pills and max parallel', () => {
    renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running' });
    expect(screen.getByTestId('profiles-a_4kx9m2')).toBeTruthy();
    expect(screen.getByTestId('profile-label-pf_7bq2zc').textContent).toContain('planner-build');
    expect((screen.getByTestId('profile-model-pf_7bq2zc') as HTMLSelectElement).value).toBe('sonnet');
    expect(screen.getByTestId('profile-role-pf_7bq2zc-planner').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('profile-role-pf_7bq2zc-builder').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('profile-role-pf_7bq2zc-qa').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('profile-max-pf_7bq2zc').textContent).toBe('max 1');
    expect((screen.getByTestId('profile-model-pf_9c3dxe') as HTMLSelectElement).value).toBe('haiku');
  });
  it('patches the model, a role, and the max parallel of a profile', async () => {
    const updated = { ...profiles[0]! };
    const view = renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running', extra: { 'PATCH /v1/profiles/pf_7bq2zc': { status: 200, body: updated } } });
    await userEvent.selectOptions(screen.getByTestId('profile-model-pf_7bq2zc'), 'opus');
    await userEvent.click(screen.getByTestId('profile-role-pf_7bq2zc-qa'));
    await userEvent.click(screen.getByTestId('profile-max-inc-pf_7bq2zc'));
    await waitFor(() => expect(view.fake.calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([
      { model: 'opus' }, { roles: ['planner', 'builder', 'qa'] }, { max_parallel: 2 },
    ]));
  });
  it('refuses to remove the last role and keeps max parallel at 1 or more', async () => {
    const view = renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running' });
    await userEvent.click(screen.getByTestId('profile-role-pf_9c3dxe-qa'));
    expect(screen.getByTestId('profile-error-pf_9c3dxe').textContent).toContain('at least one role');
    expect((screen.getByTestId('profile-max-dec-pf_9c3dxe') as HTMLButtonElement).disabled).toBe(true);
    expect(view.fake.calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
  it('shows only the profiles of the given account', () => {
    const other = { ...profiles[0]!, id: 'pf_zzzzzz', account_id: 'a_other1' };
    renderScreen(<ProfilesList accountId={A} profiles={[...profiles, other]} />, { fixture: 'running' });
    expect(screen.queryByTestId('profile-row-pf_zzzzzz')).toBeNull();
  });
  it('toggle patches the state between active and disabled', async () => {
    const view = renderScreen(<ProfilesList accountId={A} profiles={profiles} />, {
      fixture: 'running', extra: { 'PATCH /v1/profiles/pf_7bq2zc': { status: 200, body: { ...profiles[0], state: 'disabled' } } },
    });
    expect(screen.getByTestId('profile-toggle-pf_7bq2zc').textContent).toBe('Disable');
    await userEvent.click(screen.getByTestId('profile-toggle-pf_7bq2zc'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(view.fake.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ state: 'disabled' });
  });
  it('a disabled profile offers Enable and patches to active', async () => {
    const disabled = [{ ...profiles[0]!, state: 'disabled' as const }];
    const view = renderScreen(<ProfilesList accountId={A} profiles={disabled} />, {
      fixture: 'running', extra: { 'PATCH /v1/profiles/pf_7bq2zc': { status: 200, body: profiles[0] } },
    });
    expect(screen.getByTestId('profile-toggle-pf_7bq2zc').textContent).toBe('Enable');
    await userEvent.click(screen.getByTestId('profile-toggle-pf_7bq2zc'));
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ state: 'active' }));
  });
  it('delete calls the delete endpoint', async () => {
    const view = renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running', extra: { 'DELETE /v1/profiles/pf_9c3dxe': { status: 204 } } });
    await userEvent.click(screen.getByTestId('profile-delete-pf_9c3dxe'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'DELETE' && c.url === '/v1/profiles/pf_9c3dxe')).toBe(true));
  });
  it('shows an inline error when delete fails', async () => {
    renderScreen(<ProfilesList accountId={A} profiles={profiles} />, { fixture: 'running', extra: { 'DELETE /v1/profiles/pf_9c3dxe': problem(409, 'conflict_state', 'Profile is in use') } });
    await userEvent.click(screen.getByTestId('profile-delete-pf_9c3dxe'));
    await waitFor(() => expect(screen.getByTestId('profile-error-pf_9c3dxe').textContent).toBe('Profile is in use'));
  });
  it('renders an empty container for no profiles', () => {
    renderScreen(<ProfilesList accountId={A} profiles={[]} />, { fixture: 'running' });
    expect(screen.getByTestId('profiles-a_4kx9m2')).toBeTruthy();
  });
});

describe('ProfileForm', () => {
  const profile = fixtureBody('running', 'listProfiles').items[0];
  it('has the fields with defaults', () => {
    renderScreen(<ProfileForm accountId={A} settings={settings} />, { fixture: 'running' });
    expect(screen.getByTestId('profile-form-a_4kx9m2')).toBeTruthy();
    expect(screen.getByLabelText('Label')).toBe(screen.getByTestId('profile-label'));
    const model = screen.getByTestId('profile-model') as HTMLSelectElement;
    expect([...model.options].map((o) => o.value)).toEqual(['sonnet', 'haiku', 'opus']);
    expect(model.value).toBe('sonnet');
    expect((screen.getByTestId('profile-max-parallel') as HTMLInputElement).value).toBe('1');
    for (const r of ['planner', 'builder', 'qa']) expect((screen.getByTestId('profile-role-' + r) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByTestId('profile-submit')).toBeTruthy();
  });
  it('disables models listed in settings.disallowed_models and defaults to an allowed one', () => {
    renderScreen(<ProfileForm accountId={A} settings={{ ...settings, disallowed_models: ['sonnet', 'opus'] }} />, { fixture: 'running' });
    const model = screen.getByTestId('profile-model') as HTMLSelectElement;
    expect([...model.options].map((o) => o.disabled)).toEqual([true, false, true]);
    expect(model.value).toBe('haiku');
  });
  it('creates a profile with the chosen values', async () => {
    const view = renderScreen(<ProfileForm accountId={A} settings={settings} />, { fixture: 'running', extra: { 'POST /v1/accounts/a_4kx9m2/profiles': { status: 201, body: profile } } });
    await userEvent.type(screen.getByTestId('profile-label'), 'qa-haiku-2');
    await userEvent.selectOptions(screen.getByTestId('profile-model'), 'haiku');
    await userEvent.click(screen.getByTestId('profile-role-qa'));
    fireEvent.change(screen.getByTestId('profile-max-parallel'), { target: { value: '2' } });
    await userEvent.click(screen.getByTestId('profile-submit'));
    await waitFor(() => expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(true));
    expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ label: 'qa-haiku-2', model: 'haiku', roles: ['qa'], max_parallel: 2 });
    await waitFor(() => expect((screen.getByTestId('profile-label') as HTMLInputElement).value).toBe(''));
  });
  it('requires at least one role', async () => {
    const view = renderScreen(<ProfileForm accountId={A} settings={settings} />, { fixture: 'running' });
    await userEvent.type(screen.getByTestId('profile-label'), 'x');
    await userEvent.click(screen.getByTestId('profile-submit'));
    expect(screen.getByTestId('profile-form-error').textContent).toBe('Pick at least one role');
    expect(view.fake.calls.some((c) => c.method === 'POST')).toBe(false);
  });
  it('shows the server detail for disallowed_model', async () => {
    renderScreen(<ProfileForm accountId={A} settings={settings} />, { fixture: 'running', extra: { 'POST /v1/accounts/a_4kx9m2/profiles': problem(422, 'disallowed_model', 'Model opus is not allowed') } });
    await userEvent.type(screen.getByTestId('profile-label'), 'x');
    await userEvent.click(screen.getByTestId('profile-role-builder'));
    await userEvent.click(screen.getByTestId('profile-submit'));
    await waitFor(() => expect(screen.getByTestId('profile-form-error').textContent).toBe('Model opus is not allowed'));
  });
  it('works while settings are not loaded yet', () => {
    renderScreen(<ProfileForm accountId={A} settings={null} />, { fixture: 'running' });
    expect((screen.getByTestId('profile-model') as HTMLSelectElement).options).toHaveLength(3);
  });
});


describe('profiles for Antigravity and Codex accounts take model ids', () => {
  it('the add form shows a text input with suggestions, starts at the first suggestion, and posts the typed id', async () => {
    const view = renderScreen(<ProfileForm accountId={A} settings={null} provider="antigravity" />, { fixture: 'running', extra: { 'POST /v1/accounts/a_4kx9m2/profiles': { status: 201, body: profiles[0]! } } });
    const input = screen.getByTestId('profile-model') as HTMLInputElement;
    expect(input.tagName).toBe('INPUT');
    expect(input.value).toBe('gemini-4-carbon-high');
    await userEvent.type(screen.getByTestId('profile-label'), 'g');
    await userEvent.clear(input);
    await userEvent.type(input, 'gemini-4-neon-high');
    await userEvent.click(screen.getByTestId('profile-role-builder'));
    await userEvent.click(screen.getByTestId('profile-submit'));
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'POST')?.body).toMatchObject({ label: 'g', model: 'gemini-4-neon-high', roles: ['builder'] }));
  });
  it('Codex starts at gpt-5-codex', () => {
    renderScreen(<ProfileForm accountId={A} settings={null} provider="codex" />, { fixture: 'running' });
    expect((screen.getByTestId('profile-model') as HTMLInputElement).value).toBe('gpt-5-codex');
  });
  it('a row shows the model as editable text and patches it on blur', async () => {
    const view = renderScreen(<ProfilesList accountId={A} profiles={profiles.map((p) => ({ ...p, model: 'gemini-4-carbon-high' }))} provider="antigravity" />, { fixture: 'running', extra: { 'PATCH /v1/profiles/pf_7bq2zc': { status: 200, body: profiles[0]! } } });
    const input = screen.getByTestId('profile-model-pf_7bq2zc') as HTMLInputElement;
    expect(input.value).toBe('gemini-4-carbon-high');
    await userEvent.clear(input);
    await userEvent.type(input, 'gemini-4-neon-high{Enter}');
    await waitFor(() => expect(view.fake.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ model: 'gemini-4-neon-high' }));
  });
  it('Claude accounts keep the fixed model list', () => {
    renderScreen(<ProfileForm accountId={A} settings={null} />, { fixture: 'running' });
    expect((screen.getByTestId('profile-model') as HTMLSelectElement).tagName).toBe('SELECT');
  });
});
