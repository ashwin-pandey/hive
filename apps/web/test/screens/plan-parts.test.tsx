// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanEditor } from '../../src/components/plan-editor';
import { ReviseBox } from '../../src/components/revise-box';
import { PlanActions } from '../../src/components/plan-actions';

afterEach(() => cleanup());

describe('PlanEditor', () => {
  const ok = '{\n  "tasks": []\n}';
  it('is a mono textarea with the value', () => {
    render(<PlanEditor value={ok} readOnly={false} errors={[]} onChange={() => undefined} />);
    const ta = screen.getByTestId('plan-editor') as HTMLTextAreaElement;
    expect(ta.tagName).toBe('TEXTAREA');
    expect(ta.value).toBe(ok);
    expect(ta.className).toContain('mono');
    expect(ta.readOnly).toBe(false);
    expect(screen.getByLabelText('Plan (JSON)')).toBe(ta);
  });
  it('reports typed text', () => {
    const onChange = vi.fn();
    render(<PlanEditor value={ok} readOnly={false} errors={[]} onChange={onChange} />);
    fireEvent.change(screen.getByTestId('plan-editor'), { target: { value: '{}' } });
    expect(onChange).toHaveBeenCalledWith('{}');
  });
  it('shows a parse error for invalid JSON only', () => {
    const { rerender } = render(<PlanEditor value={ok} readOnly={false} errors={[]} onChange={() => undefined} />);
    expect(screen.queryByTestId('plan-parse-error')).toBeNull();
    rerender(<PlanEditor value={'{"tasks": ['} readOnly={false} errors={[]} onChange={() => undefined} />);
    expect(screen.getByTestId('plan-parse-error').getAttribute('role')).toBe('alert');
  });
  it('lists server field errors as field: message', () => {
    render(<PlanEditor value={ok} readOnly={false} errors={[{ field: 'tasks.0.title', message: 'too short' }, { field: 'tasks.1.deps', message: 'cycle' }]} onChange={() => undefined} />);
    const list = screen.getByTestId('plan-errors');
    expect(list.querySelectorAll('li')).toHaveLength(2);
    expect(list.textContent).toContain('tasks.0.title: too short');
    expect(list.textContent).toContain('tasks.1.deps: cycle');
  });
  it('omits the errors list when there are none', () => {
    render(<PlanEditor value={ok} readOnly={false} errors={[]} onChange={() => undefined} />);
    expect(screen.queryByTestId('plan-errors')).toBeNull();
  });
  it('read-only mode locks the textarea and shows the note', () => {
    render(<PlanEditor value={ok} readOnly errors={[]} onChange={() => undefined} />);
    expect((screen.getByTestId('plan-editor') as HTMLTextAreaElement).readOnly).toBe(true);
    expect(screen.getByTestId('plan-readonly')).toBeTruthy();
  });
  it('has no read-only note while editable', () => {
    render(<PlanEditor value={ok} readOnly={false} errors={[]} onChange={() => undefined} />);
    expect(screen.queryByTestId('plan-readonly')).toBeNull();
  });
});

describe('ReviseBox', () => {
  it('has a labelled textarea and a submit button disabled while empty', () => {
    render(<ReviseBox disabled={false} onSubmit={() => undefined} />);
    expect(screen.getByLabelText('Ask the planner to change the plan')).toBe(screen.getByTestId('plan-revise-input'));
    expect((screen.getByTestId('plan-revise-submit') as HTMLButtonElement).disabled).toBe(true);
  });
  it('submits the trimmed text and clears the box', async () => {
    const onSubmit = vi.fn();
    render(<ReviseBox disabled={false} onSubmit={onSubmit} />);
    await userEvent.type(screen.getByTestId('plan-revise-input'), '  Split task 2  ');
    await userEvent.click(screen.getByTestId('plan-revise-submit'));
    expect(onSubmit).toHaveBeenCalledWith('Split task 2');
    expect((screen.getByTestId('plan-revise-input') as HTMLTextAreaElement).value).toBe('');
  });
  it('is fully disabled when asked', async () => {
    render(<ReviseBox disabled onSubmit={() => undefined} />);
    expect((screen.getByTestId('plan-revise-input') as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByTestId('plan-revise-submit') as HTMLButtonElement).disabled).toBe(true);
  });
  it('whitespace only does not enable submit', async () => {
    render(<ReviseBox disabled={false} onSubmit={() => undefined} />);
    await userEvent.type(screen.getByTestId('plan-revise-input'), '   ');
    expect((screen.getByTestId('plan-revise-submit') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('PlanActions', () => {
  const base = { dirty: false, canSave: false, canApprove: true, saving: false, approving: false, conflict: false, saveError: null, approveError: null, onSave: () => undefined, onApprove: () => undefined, onReload: () => undefined };
  it('shows save and approve with their labels', () => {
    render(<PlanActions {...base} />);
    expect(screen.getByTestId('plan-save').textContent).toBe('Save edit');
    expect(screen.getByTestId('plan-approve').textContent).toBe('Approve and start');
    expect((screen.getByTestId('plan-save') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(false);
  });
  it('enables save when canSave and calls the handlers', async () => {
    const onSave = vi.fn();
    const onApprove = vi.fn();
    render(<PlanActions {...base} canSave onSave={onSave} onApprove={onApprove} />);
    await userEvent.click(screen.getByTestId('plan-save'));
    await userEvent.click(screen.getByTestId('plan-approve'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledTimes(1);
  });
  it('disables approve and shows the hint while dirty', () => {
    render(<PlanActions {...base} dirty canApprove={false} />);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('plan-dirty-hint').textContent).toBe('Save or discard your edit first');
  });
  it('shows no hint when not dirty', () => {
    render(<PlanActions {...base} />);
    expect(screen.queryByTestId('plan-dirty-hint')).toBeNull();
  });
  it('disables both buttons while saving or approving', () => {
    const { rerender } = render(<PlanActions {...base} canSave saving />);
    expect((screen.getByTestId('plan-save') as HTMLButtonElement).disabled).toBe(true);
    rerender(<PlanActions {...base} approving />);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(true);
  });
  it('shows the conflict note with a reload button', async () => {
    const onReload = vi.fn();
    render(<PlanActions {...base} conflict onReload={onReload} />);
    expect(screen.getByTestId('plan-conflict').textContent).toContain('The plan changed. Reload to see the latest.');
    await userEvent.click(screen.getByTestId('plan-conflict-reload'));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
  it('shows the approve error message and field list', () => {
    render(<PlanActions {...base} approveError={{ message: 'Plan is invalid', fields: [{ field: 'tasks.0', message: 'bad' }] }} />);
    const el = screen.getByTestId('plan-approve-error');
    expect(el.getAttribute('role')).toBe('alert');
    expect(el.textContent).toContain('Plan is invalid');
    expect(el.textContent).toContain('tasks.0: bad');
  });
  it('shows a save error', () => {
    render(<PlanActions {...base} saveError="Could not save" />);
    expect(screen.getByTestId('plan-save-error').textContent).toBe('Could not save');
  });
});
