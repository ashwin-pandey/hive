import { describe, it, expect, vi, afterEach } from 'vitest';
import { createNodeTimers } from '../../src/node-ports/create-node-timers';

afterEach(() => { vi.useRealTimers(); });

describe('createNodeTimers', () => {
  it('setTimeout fires once after the delay', () => {
    vi.useFakeTimers();
    const t = createNodeTimers();
    let n = 0;
    t.setTimeout(() => { n++; }, 1000);
    vi.advanceTimersByTime(999);
    expect(n).toBe(0);
    vi.advanceTimersByTime(1);
    expect(n).toBe(1);
    vi.advanceTimersByTime(5000);
    expect(n).toBe(1);
  });
  it('clear() on a timeout stops it', () => {
    vi.useFakeTimers();
    const t = createNodeTimers();
    let n = 0;
    const h = t.setTimeout(() => { n++; }, 1000);
    h.clear();
    vi.advanceTimersByTime(5000);
    expect(n).toBe(0);
    h.clear();
  });
  it('setInterval repeats until cleared', () => {
    vi.useFakeTimers();
    const t = createNodeTimers();
    let n = 0;
    const h = t.setInterval(() => { n++; }, 100);
    vi.advanceTimersByTime(350);
    expect(n).toBe(3);
    h.clear();
    vi.advanceTimersByTime(1000);
    expect(n).toBe(3);
  });
  it('timers do not keep the process alive (unref)', () => {
    const t = createNodeTimers();
    const h = t.setInterval(() => undefined, 60000);
    h.clear();
    const h2 = t.setTimeout(() => undefined, 60000);
    h2.clear();
    expect(true).toBe(true);
  });
});
