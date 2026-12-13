import { describe, it, expect } from 'vitest';
import { createBroadcaster } from '../../src/sse/create-broadcaster';

const row = (id: number): any => ({ id, run_id: null, task_id: null, session_id: null, ts: 0, kind: 'tick.gap', payload: {} });

describe('createBroadcaster', () => {
  it('delivers a published row to every subscriber in subscription order', () => {
    const b = createBroadcaster();
    const seen: string[] = [];
    b.subscribe((r) => seen.push('a' + r.id));
    b.subscribe((r) => seen.push('b' + r.id));
    b.publish(row(1));
    expect(seen).toEqual(['a1', 'b1']);
  });
  it('count tracks subscribers; unsubscribe stops delivery and is idempotent', () => {
    const b = createBroadcaster();
    expect(b.count()).toBe(0);
    const seen: number[] = [];
    const off = b.subscribe((r) => seen.push(r.id));
    const off2 = b.subscribe(() => undefined);
    expect(b.count()).toBe(2);
    off(); off();
    expect(b.count()).toBe(1);
    b.publish(row(2));
    expect(seen).toEqual([]);
    off2();
    expect(b.count()).toBe(0);
  });
  it('a subscriber that unsubscribes during publish does not break the others', () => {
    const b = createBroadcaster();
    const seen: string[] = [];
    const off = b.subscribe(() => { seen.push('first'); off(); });
    b.subscribe(() => seen.push('second'));
    b.publish(row(1));
    b.publish(row(2));
    expect(seen).toEqual(['first', 'second', 'second']);
  });
  it('publishing with no subscribers does nothing', () => {
    expect(() => createBroadcaster().publish(row(1))).not.toThrow();
  });
});
