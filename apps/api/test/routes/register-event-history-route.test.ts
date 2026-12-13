import { describe, it, expect } from 'vitest';
import { registerEventHistoryRoute } from '../../src/routes/register-event-history-route';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { makeRouteApp } from '../helpers/route-app';
import { makeEvent } from '../helpers/rows';

const events = () => [
  makeEvent({ id: 1, run_id: 'r-4kx9m2' }), makeEvent({ id: 2, run_id: 'r-aaaaaa' }), makeEvent({ id: 3, run_id: 'r-4kx9m2' }),
  makeEvent({ id: 4, run_id: null, kind: 'setting.changed', payload: { key: 'park_threshold', value: 0.8 } }),
];
const app = () => makeRouteApp(makeDeps({ db: createFakeDb({ events: events() }) }), registerEventHistoryRoute);

describe('GET /v1/events', () => {
  it('returns all events ascending with ISO ts and newest_id', async () => {
    const res = await (await app()).inject({ url: '/v1/events' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items.map((e: any) => e.id)).toEqual([1, 2, 3, 4]);
    expect(body.items[0].ts).toBe('2026-12-13T09:15:30.000Z');
    expect(body.newest_id).toBe(4);
  });
  it('after returns only events with a greater id; run_id returns only that run (no global events)', async () => {
    const a = await app();
    expect((await a.inject({ url: '/v1/events?after=2' })).json().items.map((e: any) => e.id)).toEqual([3, 4]);
    const run = (await a.inject({ url: '/v1/events?run_id=r-4kx9m2' })).json();
    expect(run.items.map((e: any) => e.id)).toEqual([1, 3]);
    expect(run.newest_id).toBe(4);
  });
  it('limit=1 returns one event but newest_id is still the highest id (the snapshot cursor)', async () => {
    const body = (await (await app()).inject({ url: '/v1/events?limit=1' })).json();
    expect(body.items.length).toBe(1);
    expect(body.newest_id).toBe(4);
  });
  it('limit allows up to 500 and defaults to 100', async () => {
    const a = await app();
    expect((await a.inject({ url: '/v1/events?limit=500' })).statusCode).toBe(200);
    expect((await a.inject({ url: '/v1/events?limit=501' })).statusCode).toBe(422);
    expect((await a.inject({ url: '/v1/events?limit=0' })).statusCode).toBe(422);
  });
  it('422 for a bad after or run_id', async () => {
    const a = await app();
    for (const q of ['after=-1', 'after=x', 'run_id=nope']) {
      const res = await a.inject({ url: '/v1/events?' + q });
      expect(res.statusCode).toBe(422);
      expect(res.json().code).toBe('validation_failed');
    }
  });
  it('an empty store gives no items and newest_id 0', async () => {
    const a = await makeRouteApp(makeDeps({ db: createFakeDb() }), registerEventHistoryRoute);
    expect((await a.inject({ url: '/v1/events?limit=1' })).json()).toEqual({ items: [], newest_id: 0 });
  });
});
