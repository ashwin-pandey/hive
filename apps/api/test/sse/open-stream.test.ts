import { describe, it, expect } from 'vitest';
import { openStream } from '../../src/sse/open-stream';
import { createBroadcaster } from '../../src/sse/create-broadcaster';
import { createFakeDb } from '../helpers/fake-db';
import { createFakeScheduler } from '../helpers/make-deps';
import { createFakeSink } from '../helpers/fake-sink';
import { makeEvent } from '../helpers/rows';

const T0 = Date.parse('2026-12-13T09:15:30.000Z');
const ev = (id: number, over: Record<string, unknown> = {}): any => makeEvent({ id, ts: T0 + id, ...over });
const frame = (id: number, kind = 'run.state_changed') => `id: ${id}\nevent: ${kind}\n`;

function setup(events: any[], cursor: number | null, runId: string | null = null) {
  const db = createFakeDb({ events });
  const broadcaster = createBroadcaster();
  const sched = createFakeScheduler();
  const sink = createFakeSink();
  const stream = openStream({ sink, reads: db.read, broadcaster, intervals: sched.intervals, cursor, runId: runId as any });
  return { db, broadcaster, sched, sink, stream };
}

describe('openStream: connect without a cursor', () => {
  it('writes the retry hint, then ": connected <newest_id>", replays nothing', () => {
    const { sink } = setup([ev(1), ev(2), ev(3)], null);
    expect(sink.chunks).toEqual(['retry: 3000\n\n', ': connected 3\n\n']);
  });
  it('an empty store gives ": connected 0"', () => {
    expect(setup([], null).sink.chunks).toEqual(['retry: 3000\n\n', ': connected 0\n\n']);
  });
  it('then sends live events; an id at or below the newest id is dropped as a duplicate', () => {
    const { sink, broadcaster } = setup([ev(1), ev(2)], null);
    broadcaster.publish(ev(2));
    broadcaster.publish(ev(3));
    expect(sink.chunks.length).toBe(3);
    expect(sink.chunks[2]!.startsWith(frame(3))).toBe(true);
    expect(sink.chunks[2]).toContain('"ts":"2026-12-13T09:15:30.003Z"');
  });
});

describe('openStream: connect with a cursor', () => {
  it('replays events with id > cursor in ascending order, then continues live', () => {
    const { sink, broadcaster } = setup([ev(1), ev(2), ev(3)], 1);
    expect(sink.chunks.length).toBe(3);
    expect(sink.chunks[1]!.startsWith(frame(2))).toBe(true);
    expect(sink.chunks[2]!.startsWith(frame(3))).toBe(true);
    broadcaster.publish(ev(4));
    expect(sink.chunks[3]!.startsWith(frame(4))).toBe(true);
  });
  it('cursor 0 replays everything; no ": connected" comment is written', () => {
    const { sink } = setup([ev(1), ev(2)], 0);
    expect(sink.text()).not.toContain(': connected');
    expect(sink.chunks.length).toBe(3);
  });
  it('a cursor ahead of the newest id replays nothing and stays live', () => {
    const { sink, broadcaster } = setup([ev(1), ev(2)], 10);
    expect(sink.chunks).toEqual(['retry: 3000\n\n']);
    broadcaster.publish(ev(11));
    expect(sink.chunks.length).toBe(2);
    broadcaster.publish(ev(5));
    expect(sink.chunks.length).toBe(2);
  });
  it('with a run filter only that run is replayed and streamed; global events (run_id null) are never sent', () => {
    const { sink, broadcaster } = setup([ev(1, { run_id: 'r-aaaaaa' }), ev(2, { run_id: 'r-bbbbbb' }), ev(3, { run_id: null })], 0, 'r-aaaaaa');
    expect(sink.chunks.length).toBe(2);
    expect(sink.chunks[1]!.startsWith(frame(1))).toBe(true);
    broadcaster.publish(ev(4, { run_id: 'r-bbbbbb' }));
    broadcaster.publish(ev(5, { run_id: null }));
    broadcaster.publish(ev(6, { run_id: 'r-aaaaaa' }));
    expect(sink.chunks.length).toBe(3);
    expect(sink.chunks[2]!.startsWith(frame(6))).toBe(true);
  });
});

describe('openStream: replay bound', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ev(i + 1));
  it('exactly 5000 missing events are replayed', () => {
    const { sink } = setup(many(5000), 0);
    expect(sink.chunks.length).toBe(5001);
    expect(sink.ended).toBe(false);
  });
  it('5001 missing events: only retry plus the replay_too_large error with the newest id, then the response ends and the subscriber is gone', () => {
    const { sink, broadcaster, sched } = setup(many(5001), 0);
    expect(sink.chunks).toEqual([
      'retry: 3000\n\n',
      'event: error\ndata: {"code":"replay_too_large","message":"more than 5000 events missed; reload snapshots and reconnect with newest_id","newest_id":5001}\n\n',
    ]);
    expect(sink.ended).toBe(true);
    expect(broadcaster.count()).toBe(0);
    expect(sched.pending()).toBe(0);
  });
  it('the bound counts events of all runs even when a run filter is given', () => {
    const events = many(5001).map((e) => ({ ...e, run_id: 'r-bbbbbb' }));
    const { sink } = setup(events, 0, 'r-aaaaaa');
    expect(sink.chunks.length).toBe(2);
    expect(sink.text()).toContain('replay_too_large');
  });
});

describe('openStream: heartbeat', () => {
  it('writes ": ping" every 15000 ms regardless of events', () => {
    const { sink, sched, broadcaster } = setup([], null);
    sched.advance(14999);
    expect(sink.text()).not.toContain(': ping');
    sched.advance(1);
    expect(sink.chunks.filter((c) => c === ': ping\n\n').length).toBe(1);
    broadcaster.publish(ev(1));
    sched.advance(15000);
    expect(sink.chunks.filter((c) => c === ': ping\n\n').length).toBe(2);
  });
});

describe('openStream: close, shutdown and backpressure', () => {
  it('close removes the subscriber and the heartbeat timer and stops writing; it is idempotent', () => {
    const { sink, broadcaster, sched, stream } = setup([], null);
    expect(broadcaster.count()).toBe(1);
    expect(sched.pending()).toBe(1);
    stream.close(); stream.close();
    expect(broadcaster.count()).toBe(0);
    expect(sched.pending()).toBe(0);
    const n = sink.chunks.length;
    broadcaster.publish(ev(1));
    sched.advance(60000);
    expect(sink.chunks.length).toBe(n);
  });
  it('shutdown writes ": bye", ends the response and cleans up', () => {
    const { sink, broadcaster, sched, stream } = setup([], null);
    stream.shutdown();
    expect(sink.chunks[sink.chunks.length - 1]).toBe(': bye\n\n');
    expect(sink.ended).toBe(true);
    expect(broadcaster.count()).toBe(0);
    expect(sched.pending()).toBe(0);
  });
  it('when write returns false, later frames wait for drain and keep their order', () => {
    const { sink, broadcaster } = setup([], null);
    sink.block = true;
    broadcaster.publish(ev(1));
    broadcaster.publish(ev(2));
    broadcaster.publish(ev(3));
    expect(sink.chunks.length).toBe(3);
    sink.drain();
    expect(sink.chunks.length).toBe(5);
    expect(sink.chunks[3]!.startsWith(frame(2))).toBe(true);
    expect(sink.chunks[4]!.startsWith(frame(3))).toBe(true);
  });
  it('destroys the socket and cleans up when more than 1000 frames are queued', () => {
    const { sink, broadcaster, sched } = setup([], null);
    sink.block = true;
    for (let i = 1; i <= 1005; i++) broadcaster.publish(ev(i));
    expect(sink.destroyed).toBe(true);
    expect(broadcaster.count()).toBe(0);
    expect(sched.pending()).toBe(0);
  });
});

describe('openStream: the sse-spec worked example', () => {
  it('after=41 with events 42 and 43, event 44 later, then a heartbeat, produces exactly the documented bytes', () => {
    const e42 = { id: 42, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: Date.parse('2026-12-13T09:15:30.000Z'), kind: 'run.state_changed', payload: { from: 'planning', to: 'awaiting_approval', event: 'plan_ready', pause_reason: null } };
    const e43 = { id: 43, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: Date.parse('2026-12-13T09:15:30.010Z'), kind: 'plan.saved', payload: { plan_id: 'r-4kx9m2.v1', version: 1, task_count: 4 } };
    const e44 = { id: 44, run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t2', session_id: null, ts: Date.parse('2026-12-13T09:15:34.200Z'), kind: 'task.wait_changed', payload: { wait_reason: 'limit', wait_until: 1797120000000 } };
    const { sink, sched, broadcaster } = setup([e42, e43], 41);
    sched.advance(4000);
    broadcaster.publish(e44 as any);
    sched.advance(11000);
    expect(sink.text()).toBe(
      'retry: 3000\n\n'
      + 'id: 42\nevent: run.state_changed\ndata: {"id":42,"run_id":"r-4kx9m2","task_id":null,"session_id":null,"ts":"2026-12-13T09:15:30.000Z","kind":"run.state_changed","payload":{"from":"planning","to":"awaiting_approval","event":"plan_ready","pause_reason":null}}\n\n'
      + 'id: 43\nevent: plan.saved\ndata: {"id":43,"run_id":"r-4kx9m2","task_id":null,"session_id":null,"ts":"2026-12-13T09:15:30.010Z","kind":"plan.saved","payload":{"plan_id":"r-4kx9m2.v1","version":1,"task_count":4}}\n\n'
      + 'id: 44\nevent: task.wait_changed\ndata: {"id":44,"run_id":"r-4kx9m2","task_id":"r-4kx9m2.t2","session_id":null,"ts":"2026-12-13T09:15:34.200Z","kind":"task.wait_changed","payload":{"wait_reason":"limit","wait_until":1797120000000}}\n\n'
      + ': ping\n\n',
    );
  });
});
