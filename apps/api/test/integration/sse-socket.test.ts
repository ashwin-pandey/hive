import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeRealServices, type RealServices } from '../helpers/real-services';
import { openSse } from '../helpers/sse-client';

let r: RealServices;
beforeEach(async () => { r = await makeRealServices(); });
afterEach(async () => { await r.close(); });

const TS = 1800000000000;
const ev = (gap: number) => ({ run_id: null, task_id: null, session_id: null, ts: TS, kind: 'tick.gap' as const, payload: { gap_ms: gap, extended: true } });
const insert = (n: number): number[] => r.services.deps.db.tx((t) => Array.from({ length: n }, (_, i) => t.insertEvent(ev(20000 + i))));
const auth = (): Record<string, string> => ({ 'X-Orch-Token': r.token });
const path = '/v1/events/stream';

describe('SSE over a real socket (sse-spec sections 1 to 7)', () => {
  it('status 200, the four exact headers, retry hint then ": connected <newest>" when there is no cursor', async () => {
    insert(2);
    const c = await openSse({ port: r.port, path, headers: auth() });
    expect(c.status).toBe(200);
    expect(c.headers['content-type']).toBe('text/event-stream; charset=utf-8');
    expect(c.headers['cache-control']).toBe('no-cache, no-transform');
    expect(c.headers['connection']).toBe('keep-alive');
    expect(c.headers['x-accel-buffering']).toBe('no');
    await c.waitFor((f) => f.length >= 2);
    expect(c.raw()).toBe('retry: 3000\n\n: connected 2\n\n');
    c.close();
  });

  it('a live event committed after connect arrives as id/event/data with an ISO timestamp', async () => {
    const c = await openSse({ port: r.port, path, headers: auth() });
    await c.waitFor((f) => f.length >= 2);
    const [id] = insert(1);
    const frames = await c.waitFor((f) => f.length >= 3);
    const f = frames[2]!;
    expect(f.id).toBe(String(id));
    expect(f.event).toBe('tick.gap');
    expect(JSON.parse(f.data!)).toEqual({ id, run_id: null, task_id: null, session_id: null, ts: new Date(TS).toISOString(), kind: 'tick.gap', payload: { gap_ms: 20000, extended: true } });
    c.close();
  });

  it('after=<n> replays only later events in ascending order; Last-Event-ID wins over after', async () => {
    const ids = insert(3);
    const a = await openSse({ port: r.port, path: `${path}?after=${ids[0]}`, headers: auth() });
    await a.waitFor((f) => f.length >= 3);
    expect(a.frames.slice(1).map((f) => f.id)).toEqual([String(ids[1]), String(ids[2])]);
    a.close();
    const b = await openSse({ port: r.port, path: `${path}?after=0`, headers: { ...auth(), 'Last-Event-ID': String(ids[1]) } });
    await b.waitFor((f) => f.length >= 2);
    expect(b.frames.slice(1).map((f) => f.id)).toEqual([String(ids[2])]);
    b.close();
  });

  it('more than 5000 missed events: one error frame replay_too_large with newest_id, then the response ends', async () => {
    const ids = insert(5001);
    const c = await openSse({ port: r.port, path: `${path}?after=0`, headers: auth() });
    await c.waitEnd(20000);
    const err = c.frames.find((f) => f.event === 'error');
    expect(err?.id).toBeNull();
    expect(JSON.parse(err!.data!)).toEqual({ code: 'replay_too_large', message: 'more than 5000 events missed; reload snapshots and reconnect with newest_id', newest_id: ids[ids.length - 1] });
    expect(c.frames.filter((f) => f.id !== null)).toHaveLength(0);
  });

  it('auth is checked before the stream starts: no token 401, bad Host 403, malformed after 422', async () => {
    const anon = await openSse({ port: r.port, path });
    expect(anon.status).toBe(401);
    await anon.waitEnd();
    expect(JSON.parse(anon.raw()).code).toBe('unauthorized');
    const host = await openSse({ port: r.port, path, headers: { ...auth(), Host: 'evil.example:1' } });
    expect(host.status).toBe(403);
    await host.waitEnd();
    expect(JSON.parse(host.raw()).code).toBe('forbidden_origin');
    const bad = await openSse({ port: r.port, path: `${path}?after=abc`, headers: auth() });
    expect(bad.status).toBe(422);
    await bad.waitEnd();
    expect(JSON.parse(bad.raw()).code).toBe('validation_failed');
  });

  it('a client disconnect removes its subscriber from the broadcaster', async () => {
    const b = r.services.deps.broadcaster;
    const before = b.count();
    const c = await openSse({ port: r.port, path, headers: auth() });
    await c.waitFor((f) => f.length >= 2);
    expect(b.count()).toBe(before + 1);
    c.close();
    for (let i = 0; i < 100 && b.count() !== before; i++) await new Promise((res) => setTimeout(res, 20));
    expect(b.count()).toBe(before);
  });

  it('closing the service ends open streams with ": bye"', async () => {
    const c = await openSse({ port: r.port, path, headers: auth() });
    await c.waitFor((f) => f.length >= 2);
    await r.services.app.close();
    await c.waitEnd();
    expect(c.raw()).toContain(': bye\n\n');
    r.services.app.close = async () => undefined;
  });
});
