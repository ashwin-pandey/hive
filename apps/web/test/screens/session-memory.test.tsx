// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { SessionLog } from '../../src/components/session-log';
import { MemoryNotes } from '../../src/components/memory-notes';
import { renderScreen } from '../helpers/render';
import { problem } from '../helpers/fake-fetch';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { MemoryNote, Session } from '../../src/api/types';

afterEach(() => cleanup());
const sessions = Object.values(stateFromFixture('running').sessions);
const t2Sessions = sessions.filter((s) => s.task_id === 'r-4kx9m2.t2');

describe('SessionLog', () => {
  it('shows an empty text when the task has no session', () => {
    renderScreen(<SessionLog sessions={[]} />, { fixture: 'running' });
    expect(screen.getByTestId('task-session-empty').textContent).toBe('No session yet.');
    expect(screen.getByTestId('task-session-log')).toBeTruthy();
  });
  it('labels the select as role attempt N, state and loads the last 200 lines', async () => {
    const view = renderScreen(<SessionLog sessions={t2Sessions} />, { fixture: 'running' });
    const sel = screen.getByTestId('task-session-select') as HTMLSelectElement;
    expect(sel.options[0]?.textContent).toBe('builder attempt 1, running');
    expect(sel.value).toBe('s_k3m9q2xa');
    await waitFor(() => expect(screen.getByTestId('session-log-tail').textContent).toContain('Reading src/tickets.ts'));
    expect(view.fake.calls[0]?.url).toBe('/v1/sessions/s_k3m9q2xa?tail_lines=200');
    expect(screen.getByTestId('session-log-tail').className).toContain('mono');
  });
  it('selects the latest session by default and lets the user switch', async () => {
    const two: Session[] = [{ ...t2Sessions[0]!, id: 's_aaaaaaa1', attempt: 0, state: 'closed', started_at: '2026-12-13T08:00:00.000Z' }, t2Sessions[0]!];
    const view = renderScreen(<SessionLog sessions={two} />, { fixture: 'running', extra: { 'GET /v1/sessions/s_aaaaaaa1?tail_lines=200': { status: 200, body: { ...two[0]!, log_tail: 'older log' } } } });
    expect((screen.getByTestId('task-session-select') as HTMLSelectElement).value).toBe('s_k3m9q2xa');
    await userEvent.selectOptions(screen.getByTestId('task-session-select'), 's_aaaaaaa1');
    await waitFor(() => expect(screen.getByTestId('session-log-tail').textContent).toContain('older log'));
    expect(view.fake.calls.some((c) => c.url === '/v1/sessions/s_aaaaaaa1?tail_lines=200')).toBe(true);
  });
  it('refresh fetches the log again', async () => {
    const view = renderScreen(<SessionLog sessions={t2Sessions} />, { fixture: 'running' });
    await waitFor(() => expect(view.fake.calls).toHaveLength(1));
    await userEvent.click(screen.getByTestId('session-log-refresh'));
    await waitFor(() => expect(view.fake.calls).toHaveLength(2));
  });
  it('fetches again when the selected session changes state', async () => {
    function Harness() {
      const [s, setS] = useState(t2Sessions[0]!);
      return <div><button data-testid="end" onClick={() => setS({ ...s, state: 'ended', ended_at: '2026-12-13T09:30:00.000Z' })}>end</button><SessionLog sessions={[s]} /></div>;
    }
    const view = renderScreen(<Harness />, { fixture: 'running' });
    await waitFor(() => expect(view.fake.calls).toHaveLength(1));
    await userEvent.click(screen.getByTestId('end'));
    await waitFor(() => expect(view.fake.calls).toHaveLength(2));
  });
  it('shows a message when the log cannot be loaded', async () => {
    renderScreen(<SessionLog sessions={t2Sessions} />, { fixture: 'running', extra: { 'GET /v1/sessions/s_k3m9q2xa?tail_lines=200': problem(404, 'not_found', 'gone') } });
    await waitFor(() => expect(screen.getByTestId('session-log-tail').textContent).toBe('Could not load the log.'));
  });
});

describe('MemoryNotes', () => {
  const note = (seq: number, task: string | null, session = 's_k3m9q2xa'): MemoryNote => ({ seq, session_id: session, task_id: task, text: 'note ' + seq, created_at: '2026-12-13T09:12:30.000Z' });
  it('shows the untrusted heading and the empty text', () => {
    render(<MemoryNotes notes={[]} taskId={null} />);
    expect(screen.getByTestId('task-memory').textContent).toContain('Run memory (untrusted notes from earlier sessions)');
    expect(screen.getByTestId('task-memory-empty').textContent).toBe('No notes yet.');
  });
  it('shows each note with its text and a short session id', () => {
    render(<MemoryNotes notes={[note(1, 'r-4kx9m2.t1', 's_p1a2b3cd')]} taskId="r-4kx9m2.t1" />);
    const row = screen.getByTestId('memory-note-1');
    expect(row.textContent).toContain('note 1');
    expect(row.textContent).toContain('s_p1a2b3');
    expect(row.textContent).not.toContain('s_p1a2b3cd');
  });
  it('lists the notes of this task first, then the rest, each group by seq', () => {
    const notes = [note(1, 'r-4kx9m2.t1'), note(2, 'r-4kx9m2.t2'), note(3, 'r-4kx9m2.t1'), note(4, null), note(5, 'r-4kx9m2.t2')];
    render(<MemoryNotes notes={notes} taskId="r-4kx9m2.t2" />);
    const order = [...screen.getByTestId('task-memory').querySelectorAll('[data-testid^="memory-note-"]')].map((e) => e.getAttribute('data-testid'));
    expect(order).toEqual(['memory-note-2', 'memory-note-5', 'memory-note-1', 'memory-note-3', 'memory-note-4']);
  });
  it('keeps plain seq order with no selected task', () => {
    render(<MemoryNotes notes={[note(2, null), note(1, null)]} taskId={null} />);
    const order = [...screen.getByTestId('task-memory').querySelectorAll('[data-testid^="memory-note-"]')].map((e) => e.getAttribute('data-testid'));
    expect(order).toEqual(['memory-note-1', 'memory-note-2']);
  });
});
