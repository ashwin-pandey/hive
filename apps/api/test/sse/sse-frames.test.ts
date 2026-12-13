import { describe, it, expect } from 'vitest';
import { frameBye, frameConnected, frameEvent, framePing, frameReplayTooLarge, frameRetry } from '../../src/sse/sse-frames';

describe('sse frames', () => {
  it('fixed frames', () => {
    expect(frameRetry()).toBe('retry: 3000\n\n');
    expect(framePing()).toBe(': ping\n\n');
    expect(frameBye()).toBe(': bye\n\n');
    expect(frameConnected(0)).toBe(': connected 0\n\n');
    expect(frameConnected(41)).toBe(': connected 41\n\n');
  });
  it('event frame: id, event kind, one data line of JSON, blank line (sse-spec worked example, event 43)', () => {
    const e = { id: 43, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: '2026-12-13T09:15:30.010Z', kind: 'plan.saved', payload: { plan_id: 'r-4kx9m2.v1', version: 1, task_count: 4 } };
    expect(frameEvent(e)).toBe(
      'id: 43\nevent: plan.saved\ndata: {"id":43,"run_id":"r-4kx9m2","task_id":null,"session_id":null,"ts":"2026-12-13T09:15:30.010Z","kind":"plan.saved","payload":{"plan_id":"r-4kx9m2.v1","version":1,"task_count":4}}\n\n',
    );
  });
  it('event data stays on one line even when a payload string contains a newline', () => {
    const f = frameEvent({ id: 1, kind: 'error', payload: { message: 'a\nb' } } as any);
    expect(f.split('\n').filter((l) => l.startsWith('data: ')).length).toBe(1);
    expect(f.endsWith('\n\n')).toBe(true);
  });
  it('replay_too_large error frame has no id line and matches the spec bytes', () => {
    expect(frameReplayTooLarge(6000)).toBe(
      'event: error\ndata: {"code":"replay_too_large","message":"more than 5000 events missed; reload snapshots and reconnect with newest_id","newest_id":6000}\n\n',
    );
  });
});
