// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { PermissionsCard } from '../../src/components/permissions-card';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';

afterEach(() => cleanup());
const groups = (offId?: string) => ['make', 'python'].map((id) => ({ id, label: id.toUpperCase(), description: 'd', rules: ['Bash(' + id + ' test*)'], enabled: id !== offId }));
const perms = (offId?: string, custom: string[] = [], def: 'strict' | 'standard' = 'standard') => ({ groups: groups(offId), custom, default_preset: def });
const GET = 'GET /v1/permissions';
const PUT = 'PUT /v1/permissions';

describe('PermissionsCard default preset', () => {
  it('saves the default permission setting for new runs', async () => {
    const view = renderScreen(<PermissionsCard />, { fixture: 'running', extra: {
      [GET]: { status: 200, body: perms() },
      [PUT]: { status: 200, body: perms(undefined, [], 'strict') },
    } });
    await waitFor(() => expect(screen.getByTestId('perm-default-standard').getAttribute('aria-pressed')).toBe('true'));
    await userEvent.click(screen.getByTestId('perm-default-strict'));
    await userEvent.click(screen.getByTestId('perm-save'));
    await waitFor(() => expect(screen.getByTestId('perm-saved')).toBeTruthy());
    expect(view.fake.calls.find((c) => c.method === 'PUT')!.body).toEqual({ disabled_groups: [], custom: [], default_preset: 'strict' });
    expect(screen.getByTestId('perm-default-strict').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('PermissionsCard', () => {
  it('shows each group as a switch and the Default state', async () => {
    renderScreen(<PermissionsCard />, { fixture: 'running', extra: { [GET]: { status: 200, body: perms() } } });
    await waitFor(() => expect(screen.getByTestId('perm-toggle-make')).toBeTruthy());
    expect((screen.getByTestId('perm-toggle-make') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId('permissions-state').textContent).toBe('Default');
    expect((screen.getByTestId('perm-save') as HTMLButtonElement).disabled).toBe(true);
  });
  it('switching a group off and adding a command saves both', async () => {
    const view = renderScreen(<PermissionsCard />, { fixture: 'running', extra: {
      [GET]: { status: 200, body: perms() },
      [PUT]: { status: 200, body: perms('make', ['Bash(npm run e2e*)']) },
    } });
    await waitFor(() => expect(screen.getByTestId('perm-toggle-make')).toBeTruthy());
    await userEvent.click(screen.getByTestId('perm-toggle-make'));
    fireEvent.change(screen.getByTestId('perm-custom'), { target: { value: 'Bash(npm run e2e*)\n' } });
    await userEvent.click(screen.getByTestId('perm-save'));
    await waitFor(() => expect(screen.getByTestId('perm-saved')).toBeTruthy());
    const put = view.fake.calls.find((c) => c.method === 'PUT');
    expect(put!.body).toEqual({ disabled_groups: ['make'], custom: ['Bash(npm run e2e*)'], default_preset: 'standard' });
    expect(screen.getByTestId('permissions-state').textContent).toBe('Customised');
  });
  it('shows the server reason when a command is refused', async () => {
    renderScreen(<PermissionsCard />, { fixture: 'running', extra: {
      [GET]: { status: 200, body: perms() },
      [PUT]: problem(422, 'validation_failed', 'bad', { fields: [{ field: 'custom', message: 'Bash(git push*): It overlaps Bash(git push*), which Hive always blocks.' }] }),
    } });
    await waitFor(() => expect(screen.getByTestId('perm-custom')).toBeTruthy());
    fireEvent.change(screen.getByTestId('perm-custom'), { target: { value: 'Bash(git push*)' } });
    await userEvent.click(screen.getByTestId('perm-save'));
    await waitFor(() => expect(screen.getByTestId('perm-error').textContent).toContain('always blocks'));
  });
});
