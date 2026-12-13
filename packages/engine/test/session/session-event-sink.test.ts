import { describe, it, expect } from 'vitest';
import type { RateLimitEvent, SessionEvent, SessionLogLine } from '@orch/core';
import { createTestEnv } from '../../src/testing/test-env';
import { createEventSink } from '../../src/session-event-sink';

const LOG = '/home/orch/logs/r-000001/s_00000001.jsonl';
function mk(env = createTestEnv()) {
  const holder = { buffer: [] as SessionLogLine[], flushTimer: null as { clear(): void } | null };
  const rates: RateLimitEvent[] = [];
  const sink = createEventSink(env.ctx, holder, LOG, (e) => rates.push(e));
  return { env, holder, rates, sink };
}
const text = (t: string): SessionEvent => ({ type: 'text', text: t });

describe('createEventSink', () => {
  it('onEvent buffers lines with the current time; flush appends one JSON object per line and empties the buffer', async () => {
    const { env, holder, sink } = mk();
    sink.onEvent(text('a'));
    env.clock.advance(10);
    sink.onEvent(text('b'));
    expect(holder.buffer).toEqual([{ ts: 1800000000000, event: text('a') }, { ts: 1800000000010, event: text('b') }]);
    await sink.flush();
    expect(holder.buffer).toEqual([]);
    expect(env.fs.files.get(LOG)).toBe('{"ts":1800000000000,"event":{"type":"text","text":"a"}}\n{"ts":1800000000010,"event":{"type":"text","text":"b"}}\n');
    await sink.flush();
    expect(env.fs.files.get(LOG)!.split('\n').length).toBe(3);
  });
  it('a second flush appends to the file', async () => {
    const { env, sink } = mk();
    sink.onEvent(text('a')); await sink.flush();
    sink.onEvent(text('b')); await sink.flush();
    expect(env.fs.files.get(LOG)!.trim().split('\n').length).toBe(2);
  });
  it('rate_limit events are forwarded at once, other events are not', () => {
    const { rates, sink } = mk();
    const rl: RateLimitEvent = { type: 'rate_limit', status: 'allowed', rate_limit_type: null, resets_at: null, five_hour: null, seven_day: null };
    sink.onEvent(text('x'));
    sink.onEvent(rl);
    expect(rates).toEqual([rl]);
  });
  it('start arms a timer every 250 ms that flushes and re-arms; stop clears it', async () => {
    const { env, holder, sink } = mk();
    sink.start();
    expect(env.timers.delays).toEqual([250]);
    expect(holder.flushTimer).not.toBeNull();
    sink.onEvent(text('a'));
    env.timers.fire();
    await new Promise((r) => setImmediate(r));
    expect(env.fs.files.get(LOG)).toContain('"text":"a"');
    expect(env.timers.delays).toEqual([250, 250]);
    sink.stop();
    expect(env.timers.count()).toBe(0);
    expect(holder.flushTimer).toBeNull();
  });
  it('a failing append is logged and the lines are kept for the next flush', async () => {
    const { env, holder, sink } = mk();
    const orig = env.fs.appendFile.bind(env.fs);
    env.fs.appendFile = async () => { throw new Error('disk full'); };
    sink.onEvent(text('a'));
    await sink.flush();
    expect(holder.buffer.length).toBe(1);
    expect(env.log.find('job.error')[0]!.fields).toEqual({ job: 'session-log:' + LOG, error: 'disk full' });
    env.fs.appendFile = orig;
    await sink.flush();
    expect(holder.buffer.length).toBe(0);
  });
});
