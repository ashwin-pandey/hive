import { describe, it, expect } from 'vitest';
import { startServer } from '../../src/app/start-server';
import { makeDeps, TOKEN } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { NOW } from '../helpers/rows';

function fakeApp(address: unknown = { port: 8787 }, log: string[] = []) {
  return {
    listen: async (o: any) => { log.push(`listen ${o.host}:${o.port}`); },
    close: async () => { log.push('close'); },
    server: { address: () => address as any },
  };
}

describe('startServer', () => {
  it('starts the engine, then listens on config server.bind and server.port, then prints exactly one launch line', async () => {
    const deps = makeDeps();
    const log: string[] = [];
    const lines: string[] = [];
    deps.engine.start = async () => { log.push('engine.start'); };
    const r = await startServer({ app: fakeApp({ port: 8787 }, log), deps, print: (l) => lines.push(l) });
    expect(log).toEqual(['engine.start', 'listen 127.0.0.1:8787']);
    expect(lines).toEqual([`Orchestrator ready: http://127.0.0.1:8787/?t=${TOKEN}`]);
    expect(r.port).toBe(8787);
  });
  it('prints the actual listening port from server.address()', async () => {
    const deps = makeDeps();
    deps.config.server.port = 0;
    const lines: string[] = [];
    const r = await startServer({ app: fakeApp({ port: 51234 }), deps, print: (l) => lines.push(l) });
    expect(r.port).toBe(51234);
    expect(lines[0]).toBe(`Orchestrator ready: http://127.0.0.1:51234/?t=${TOKEN}`);
  });
  it('falls back to the configured port when address() is not an object', async () => {
    const deps = makeDeps();
    const lines: string[] = [];
    await startServer({ app: fakeApp('/tmp/sock'), deps, print: (l) => lines.push(l) });
    expect(lines[0]).toContain(':8787/');
  });
  it('purges old idempotency records every hour', async () => {
    const old = { key: 'k', request_hash: 'h', run_id: null, response_status: 201, response_body: '{}', created_at: NOW - 30 * 3600000 };
    const deps = makeDeps({ db: createFakeDb({ idempotency: [old] }) });
    await startServer({ app: fakeApp(), deps, print: () => undefined });
    deps.test.sched.advance(3599999);
    expect(deps.db.state.idempotency.length).toBe(1);
    deps.test.sched.advance(1);
    expect(deps.db.state.idempotency.length).toBe(0);
  });
  it('stop() clears the purge timer, closes the app, then stops the engine', async () => {
    const deps = makeDeps();
    const log: string[] = [];
    deps.engine.stop = async () => { log.push('engine.stop'); };
    const r = await startServer({ app: fakeApp({ port: 8787 }, log), deps, print: () => undefined });
    expect(deps.test.sched.pending()).toBe(1);
    await r.stop();
    expect(log.slice(-2)).toEqual(['close', 'engine.stop']);
    expect(deps.test.sched.pending()).toBe(0);
  });
});
