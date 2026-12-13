import { describe, it, expect } from 'vitest';
import { registerStreamRoute } from '../../src/sse/register-stream-route';
import { makeDeps } from '../helpers/make-deps';
import { makeRouteApp } from '../helpers/route-app';

// The happy path (headers, framing, disconnect cleanup) needs a real socket; it is covered by openStream tests and by the integration cards.
const build = async (overrides: Record<string, unknown> = {}) => {
  const deps = makeDeps(overrides);
  let route: { shutdown(): void } | undefined;
  const app = await makeRouteApp(deps, (a: any, d: any) => { route = registerStreamRoute(a, d); });
  return { deps, app, route: route! };
};

describe('registerStreamRoute: errors answered before the stream starts', () => {
  it('422 validation_failed for a malformed after, Last-Event-ID or run_id', async () => {
    const { app, deps } = await build();
    for (const req of [{ url: '/v1/events/stream?after=-1' }, { url: '/v1/events/stream?after=x' }, { url: '/v1/events/stream', headers: { 'last-event-id': 'abc' } }, { url: '/v1/events/stream?run_id=nope' }]) {
      const res = await app.inject(req as any);
      expect(res.statusCode).toBe(422);
      expect(res.headers['content-type']).toBe('application/problem+json; charset=utf-8');
      expect(res.json().code).toBe('validation_failed');
    }
    expect(deps.broadcaster.count()).toBe(0);
  });
  it('429 cap_reached with Retry-After 3 when max_sse_streams (20) streams are already open', async () => {
    const { app, deps } = await build();
    for (let i = 0; i < 20; i++) deps.broadcaster.subscribe(() => undefined);
    const res = await app.inject({ url: '/v1/events/stream' });
    expect(res.statusCode).toBe(429);
    expect(res.headers['retry-after']).toBe('3');
    expect(res.json()).toMatchObject({ code: 'cap_reached', retry_after_s: 3 });
  });
  it('the cap comes from config limits.max_sse_streams', async () => {
    const { app, deps } = await build();
    deps.config.limits.max_sse_streams = 1;
    deps.broadcaster.subscribe(() => undefined);
    expect((await app.inject({ url: '/v1/events/stream' })).statusCode).toBe(429);
  });
  it('returns a handle with shutdown() that is safe when no stream is open', async () => {
    const { route } = await build();
    expect(() => route.shutdown()).not.toThrow();
  });
});
