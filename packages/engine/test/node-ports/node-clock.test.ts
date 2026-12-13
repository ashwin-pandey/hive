import { describe, it, expect, vi, afterEach } from 'vitest';
import { createNodeClock } from '../../src/node-ports/create-node-clock';

afterEach(() => { vi.useRealTimers(); });

describe('createNodeClock', () => {
  it('now() is Date.now() and mono() never goes backwards', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1800000000000);
    const c = createNodeClock();
    expect(c.now()).toBe(1800000000000);
    vi.setSystemTime(1800000005000);
    expect(c.now()).toBe(1800000005000);
    const a = c.mono();
    const b = c.mono();
    expect(typeof a).toBe('number');
    expect(b).toBeGreaterThanOrEqual(a);
  });
});
