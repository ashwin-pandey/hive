// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsScreen } from '../../src/screens/settings-screen';
import { Header } from '../../src/components/header';
import { matchRoute } from '../../src/router';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';

afterEach(() => cleanup());
const PLACEHOLDERS = ['goal', 'repo'];
const prompt = (text: string, is_default = true) => ({ text, default_text: 'DEFAULT {{goal}} {{repo}}', is_default, placeholders: PLACEHOLDERS });
const GET = 'GET /v1/prompts/planner';

describe('SettingsScreen', () => {
  it('routes /settings and shows a Settings item in the sidebar', () => {
    expect(matchRoute('/settings')).toEqual({ name: 'settings' });
    renderScreen(<Header />, { fixture: 'running' });
    expect(screen.getByTestId('nav-settings').textContent).toContain('Settings');
  });
  it('loads the planner prompt into an editable box, marked Default', async () => {
    renderScreen(<SettingsScreen />, { fixture: 'running', extra: { [GET]: { status: 200, body: prompt('A {{goal}} {{repo}}') } } });
    await waitFor(() => expect((screen.getByTestId('planner-prompt') as HTMLTextAreaElement).value).toBe('A {{goal}} {{repo}}'));
    expect(screen.getByTestId('planner-prompt-state').textContent).toBe('Default');
    expect((screen.getByTestId('planner-prompt-save') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('planner-prompt-reset') as HTMLButtonElement).disabled).toBe(true);
  });
  it('saving sends the text and shows the Edited state', async () => {
    const view = renderScreen(<SettingsScreen />, { fixture: 'running', extra: {
      [GET]: { status: 200, body: prompt('A {{goal}} {{repo}}') },
      'PUT /v1/prompts/planner': { status: 200, body: prompt('B {{goal}} {{repo}}', false) },
    } });
    const box = (await screen.findByTestId('planner-prompt')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'B {{goal}} {{repo}}' } });
    await userEvent.click(screen.getByTestId('planner-prompt-save'));
    await waitFor(() => expect(screen.getByTestId('planner-prompt-saved')).toBeTruthy());
    expect(view.fake.calls.find((c) => c.method === 'PUT')?.body).toEqual({ text: 'B {{goal}} {{repo}}' });
    expect(screen.getByTestId('planner-prompt-state').textContent).toBe('Edited');
  });
  it('shows the server reason when the prompt is rejected, and keeps the draft', async () => {
    renderScreen(<SettingsScreen />, { fixture: 'running', extra: {
      [GET]: { status: 200, body: prompt('A {{goal}} {{repo}}') },
      'PUT /v1/prompts/planner': problem(422, 'validation_failed', 'The prompt is not valid.', { fields: [{ field: 'text', message: 'Missing placeholders: {{goal}}.' }] }),
    } });
    const box = (await screen.findByTestId('planner-prompt')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'A {{repo}}' } });
    await userEvent.click(screen.getByTestId('planner-prompt-save'));
    await waitFor(() => expect(screen.getByTestId('planner-prompt-error').textContent).toContain('Missing placeholders: {{goal}}.'));
    expect(box.value).toBe('A {{repo}}');
  });
  it('flags a placeholder that was deleted from the draft; discard and reset work', async () => {
    const view = renderScreen(<SettingsScreen />, { fixture: 'running', extra: {
      [GET]: { status: 200, body: prompt('A {{goal}} {{repo}}', false) },
      'DELETE /v1/prompts/planner': { status: 200, body: prompt('DEFAULT {{goal}} {{repo}}') },
    } });
    const box = (await screen.findByTestId('planner-prompt')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'A {{repo}}' } });
    expect(screen.getByTestId('planner-placeholders').textContent).toContain('missing');
    await userEvent.click(screen.getByTestId('planner-prompt-revert'));
    expect(box.value).toBe('A {{goal}} {{repo}}');
    await userEvent.click(screen.getByTestId('planner-prompt-reset'));
    await waitFor(() => expect(box.value).toBe('DEFAULT {{goal}} {{repo}}'));
    expect(view.fake.calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});
