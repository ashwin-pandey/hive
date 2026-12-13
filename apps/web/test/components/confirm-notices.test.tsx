// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../../src/components/confirm-dialog';
import { Notices } from '../../src/components/notices';

afterEach(() => cleanup());
const base = { title: 'Cancel run?', body: 'This stops all work.', confirmLabel: 'Cancel run', testid: 'confirm-cancel-run' };

describe('ConfirmDialog', () => {
  it('renders nothing while closed', () => {
    render(<ConfirmDialog {...base} open={false} onConfirm={() => undefined} onCancel={() => undefined} />);
    expect(screen.queryByTestId('confirm-cancel-run')).toBeNull();
  });
  it('renders an open dialog with title, body and the two buttons', () => {
    render(<ConfirmDialog {...base} open onConfirm={() => undefined} onCancel={() => undefined} />);
    const d = screen.getByTestId('confirm-cancel-run') as HTMLDialogElement;
    expect(d.tagName).toBe('DIALOG');
    expect(d.open).toBe(true);
    expect(d.textContent).toContain('Cancel run?');
    expect(d.textContent).toContain('This stops all work.');
    expect(screen.getByTestId('confirm-cancel-run-confirm').textContent).toBe('Cancel run');
    expect(screen.getByTestId('confirm-cancel-run-cancel').textContent).toBe('Cancel');
  });
  it('calls onConfirm and onCancel from the buttons', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...base} open onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent.click(screen.getByTestId('confirm-cancel-run-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('confirm-cancel-run-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('treats the dialog cancel event (Escape) as cancel', () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog {...base} open onConfirm={() => undefined} onCancel={onCancel} />);
    screen.getByTestId('confirm-cancel-run').dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('Notices', () => {
  const notices = [{ id: 7, text: 'Merge failed', run_id: 'r-4kx9m2' }, { id: 6, text: 'Disk almost full', run_id: null }];
  it('renders nothing when there are no notices', () => {
    render(<Notices notices={[]} />);
    expect(screen.queryByTestId('notices')).toBeNull();
  });
  it('renders one row per notice in the given order', () => {
    render(<Notices notices={notices} />);
    expect(screen.getByTestId('notices')).toBeTruthy();
    expect(screen.getByTestId('notice-7').textContent).toContain('Merge failed');
    expect(screen.getByTestId('notice-6').textContent).toContain('Disk almost full');
    expect(screen.getByTestId('notice-7').getAttribute('role')).toBe('alert');
  });
  it('dismisses a notice locally', async () => {
    render(<Notices notices={notices} />);
    await userEvent.click(screen.getByTestId('notice-dismiss-7'));
    expect(screen.queryByTestId('notice-7')).toBeNull();
    expect(screen.getByTestId('notice-6')).toBeTruthy();
  });
  it('hides the container once every notice is dismissed', async () => {
    render(<Notices notices={[notices[0]!]} />);
    await userEvent.click(screen.getByTestId('notice-dismiss-7'));
    expect(screen.queryByTestId('notices')).toBeNull();
  });
});
