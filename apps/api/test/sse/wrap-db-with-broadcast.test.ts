import { describe, it, expect } from 'vitest';
import { wrapDbWithBroadcast } from '../../src/sse/wrap-db-with-broadcast';
import { createBroadcaster } from '../../src/sse/create-broadcaster';
import { createFakeDb } from '../helpers/fake-db';
import { makeRun, NOW } from '../helpers/rows';

const ev = (kind: string): any => ({ run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: NOW, kind, payload: {} });

function setup() {
  const inner = createFakeDb({ runs: [makeRun()] });
  const broadcaster = createBroadcaster();
  const published: any[] = [];
  broadcaster.subscribe((r) => published.push(r));
  return { inner, db: wrapDbWithBroadcast(inner, broadcaster), published, broadcaster };
}

describe('wrapDbWithBroadcast', () => {
  it('publishes every event inserted in a transaction, with its assigned id, in order, only after commit', () => {
    const { db, published } = setup();
    let duringTx = -1;
    db.tx((t: any) => {
      t.insertEvent(ev('run.state_changed'));
      t.insertEvent(ev('plan.saved'));
      duringTx = published.length;
    });
    expect(duringTx).toBe(0);
    expect(published.map((r) => [r.id, r.kind])).toEqual([[1, 'run.state_changed'], [2, 'plan.saved']]);
    expect(published[0]).toEqual({ id: 1, ...ev('run.state_changed') });
  });
  it('publishes nothing when the transaction throws, and the database is rolled back', () => {
    const { inner, db, published } = setup();
    expect(() => db.tx((t: any) => { t.insertEvent(ev('plan.saved')); throw new Error('boom'); })).toThrow('boom');
    expect(published).toEqual([]);
    expect(inner.state.events).toEqual([]);
  });
  it('returns the callback value and still exposes the other Tx methods and reads', () => {
    const { inner, db } = setup();
    const got = db.tx((t: any) => {
      expect(t.getRun('r-4kx9m2').id).toBe('r-4kx9m2');
      t.updateRun('r-4kx9m2', 'planning', { state: 'awaiting_approval' });
      return 'done';
    });
    expect(got).toBe('done');
    expect(inner.state.runs[0].state).toBe('awaiting_approval');
    expect(db.read.getRun('r-4kx9m2').state).toBe('awaiting_approval');
  });
  it('a transaction without events publishes nothing; separate transactions publish separately', () => {
    const { db, published } = setup();
    db.tx(() => 1);
    expect(published).toEqual([]);
    db.tx((t: any) => { t.insertEvent(ev('a.b')); });
    db.tx((t: any) => { t.insertEvent(ev('c.d')); });
    expect(published.map((r) => r.id)).toEqual([1, 2]);
  });
});
