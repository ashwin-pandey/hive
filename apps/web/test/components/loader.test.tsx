import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Loader } from '../../src/components/loader';

afterEach(() => vi.useRealTimers());

describe('Loader timing', () => {
  it('shows nothing for the first 300 ms, then the loader with its accessible name, and stays 600 ms after the work ends', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Loader active label="Building" />);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByRole('status').getAttribute('aria-label')).toBe('Building');
    rerender(<Loader active={false} label="Building" />);
    act(() => { vi.advanceTimersByTime(599); });
    expect(screen.queryByRole('status')).not.toBeNull();
    act(() => { vi.advanceTimersByTime(2); });
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('never shows for work shorter than 300 ms', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Loader active />);
    act(() => { vi.advanceTimersByTime(200); });
    rerender(<Loader active={false} />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
