// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNow } from '../../src/state/use-now';

let clock = 1000;
beforeEach(() => { vi.useFakeTimers(); clock = 1000; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

function Probe(props: { intervalMs?: number }) {
  const now = useNow({ now: () => clock, ...(props.intervalMs === undefined ? {} : { intervalMs: props.intervalMs }) });
  return <span data-testid="now">{now}</span>;
}

describe('useNow', () => {
  it('returns the injected time on first render', () => {
    render(<Probe />);
    expect(screen.getByTestId('now').textContent).toBe('1000');
  });
  it('re-reads the clock every second', () => {
    render(<Probe />);
    clock = 2500;
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByTestId('now').textContent).toBe('2500');
    clock = 4000;
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByTestId('now').textContent).toBe('4000');
  });
  it('honours intervalMs', () => {
    render(<Probe intervalMs={5000} />);
    clock = 9000;
    act(() => { vi.advanceTimersByTime(4999); });
    expect(screen.getByTestId('now').textContent).toBe('1000');
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByTestId('now').textContent).toBe('9000');
  });
  it('clears its interval on unmount', () => {
    const view = render(<Probe />);
    expect(vi.getTimerCount()).toBe(1);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
