import { beforeEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { connect } from '../../src/state/connect';
import type { ConnectDeps } from '../../src/state/connect';
import { reduce } from '../../src/state/reducer';
import { initialState } from '../../src/state/initial-state';
import { EVENT_KINDS } from '../../src/api/event-kinds';
import { createApi } from '../../src/api/create-api';
import { createRequester } from '../../src/api/request';
import { FakeEventSource } from '../helpers/fake-event-source';
import { makeFakeFetch } from '../helpers/fake-fetch';
import { fixtureBody } from '../helpers/fixtures';
import { makeEvent } from '../helpers/make-event';
import type { Action, AppState } from '../../src/state/types';

beforeEach(() => FakeEventSource.reset());

function setup(extra: Parameters<typeof makeFakeFetch>[1] = {}, over: Partial<ConnectDeps> = {}) {
  const fake = makeFakeFetch('running', extra);
  const api = createApi(createRequester(fake.fetch));
  let state: AppState = initialState();
  const actions: Action[] = [];
  const conn = connect({
    api,
    dispatch: (a) => { actions.push(a); state = reduce(state, a); },
    getState: () => state,
    createEventSource: (url) => new FakeEventSource(url),
    ...over,
  });
  return { fake, conn, actions, getState: () => state };
}
const es = (i = 0) => FakeEventSource.instances[i]!;

describe('connect: boot', () => {
  it('dispatches reset, then loading, then one snapshot with startedAtEventId = newest id', async () => {
    const h = setup();
    await h.conn.ready;
    expect(h.actions[0]).toEqual({ type: 'reset' });
    expect(h.actions[1]).toEqual({ type: 'conn', conn: 'loading' });
    const snaps = h.actions.filter((a) => a.type === 'snapshot');
    expect(snaps).toHaveLength(1);
    expect(snaps[0]).toMatchObject({ type: 'snapshot', startedAtEventId: 40 });
  });
  it('asks for events first, then runs, accounts, settings, github, then profiles per account', async () => {
    const h = setup();
    await h.conn.ready;
    const urls = h.fake.calls.map((c) => c.url);
    expect(urls[0]).toBe('/v1/events?limit=1');
    expect(urls.slice(1, 5).sort()).toEqual(['/v1/accounts?limit=200', '/v1/github/status', '/v1/runs?limit=50&offset=0', '/v1/settings']);
    expect(urls[5]).toBe('/v1/accounts/a_4kx9m2/profiles?limit=200');
    expect(urls).toHaveLength(6);
  });
  it('fills runs, runOrder, runsTotal, accounts, profiles, settings, github and lastEventId', async () => {
    const h = setup();
    await h.conn.ready;
    const s = h.getState();
    expect(s.runOrder).toEqual(['r-4kx9m2']);
    expect(s.runsTotal).toBe(1);
    expect(Object.keys(s.accounts)).toEqual(['a_4kx9m2']);
    expect(Object.keys(s.profiles).sort()).toEqual(['pf_7bq2zc', 'pf_9c3dxe']);
    expect(s.settings?.global_max_parallel).toBe(4);
    expect(s.github?.ok).toBe(true);
    expect(s.lastEventId).toBe(40);
    expect(s.conn).toBe('loading');
  });
  it('opens the stream after the snapshot with after=<lastEventId>', async () => {
    const h = setup();
    await h.conn.ready;
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(es().url).toBe('/v1/events/stream?after=40');
    es().emitOpen();
    expect(h.getState().conn).toBe('live');
  });
  it('passes the state filter to listRuns', async () => {
    const runs = fixtureBody('running', 'listRuns');
    const h = setup({ 'GET /v1/runs?limit=50&offset=0&state=paused': { status: 200, body: runs } }, { stateFilter: 'paused' });
    await h.conn.ready;
    expect(h.fake.calls.map((c) => c.url)).toContain('/v1/runs?limit=50&offset=0&state=paused');
  });
  it('goes offline and opens no stream when the boot requests fail', async () => {
    const h = setup({ 'GET /v1/events?limit=1': { status: 500, body: { code: 'internal', detail: 'x', status: 500, type: 't', title: 't', retryable: false, request_id: 'r' } } });
    await h.conn.ready;
    expect(h.getState().conn).toBe('offline');
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});

describe('connect: stream', () => {
  it('registers a listener for every event kind except error, plus open and error', async () => {
    const h = setup();
    await h.conn.ready;
    const types = es().listenerTypes();
    for (const k of EVENT_KINDS) expect(types).toContain(k);
    expect(types).toContain('open');
    expect(types).toContain('error');
  });
  it('dispatches parsed event frames and dedupes by id', async () => {
    const h = setup();
    await h.conn.ready;
    const row = makeEvent({ id: 41, run_id: null, kind: 'tick.gap', payload: { gap_ms: 20000, extended: true } });
    es().emitRow(row);
    es().emitRow(row);
    expect(h.getState().lastEventId).toBe(41);
    expect(h.getState().ring).toHaveLength(1);
    expect(h.getState().lastTickGap?.gap_ms).toBe(20000);
  });
  it('an error-kind event row (has kind and payload) becomes a notice and keeps the stream', async () => {
    const h = setup();
    await h.conn.ready;
    es().emit('error', JSON.stringify(makeEvent({ id: 42, kind: 'error', payload: { code: 'x', message: 'boom', scope: 'engine' } })));
    expect(h.getState().notices[0]?.text).toBe('boom');
    expect(es().closed).toBe(false);
  });
  it('a transport error sets reconnecting; a closed connection sets offline', async () => {
    const h = setup();
    await h.conn.ready;
    es().emitOpen();
    es().emitTransportError(0);
    expect(h.getState().conn).toBe('reconnecting');
    es().emitTransportError(2);
    expect(h.getState().conn).toBe('offline');
  });
  it('replay_too_large closes the stream, reloads everything and reconnects from the new newest id', async () => {
    let calls = 0;
    const h = setup({ 'GET /v1/events?limit=1': () => { calls += 1; return { status: 200, body: { items: [], newest_id: calls === 1 ? 40 : 90 } }; } });
    await h.conn.ready;
    es().emitOpen();
    es().emitStreamError({ code: 'replay_too_large', message: 'm', newest_id: 90 });
    expect(es(0).closed).toBe(true);
    await vi.waitFor(() => expect(FakeEventSource.instances).toHaveLength(2));
    expect(es(1).url).toBe('/v1/events/stream?after=90');
    expect(h.actions.filter((a) => a.type === 'reset')).toHaveLength(2);
    expect(h.getState().lastEventId).toBe(90);
  });
  it('close() closes the stream', async () => {
    const h = setup();
    await h.conn.ready;
    h.conn.close();
    expect(es().closed).toBe(true);
  });
  it('close() before the boot finishes opens no stream', async () => {
    const h = setup();
    h.conn.close();
    await h.conn.ready;
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});
