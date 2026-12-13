import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeRealServices, type RealServices } from '../helpers/real-services';

let r: RealServices | null = null;
afterEach(async () => { await r?.close(); r = null; });

describe('createServices', () => {
  it('opens the database file under config.home and returns a 43-character token', async () => {
    r = await makeRealServices();
    expect(existsSync(join(r.home, 'orch.db'))).toBe(true);
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('the API answers GET /v1/health on the real port with the injected version and schema_version 1', async () => {
    r = await makeRealServices();
    const res = await fetch(`http://127.0.0.1:${r.port}/v1/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', version: '0.0.0-test', schema_version: 1 });
  });

  it('events inserted through the shared Db reach the broadcaster only after commit (the SSE port gap)', async () => {
    r = await makeRealServices();
    const got: Array<{ id: number; kind: string }> = [];
    const off = r.services.deps.broadcaster.subscribe((row) => { got.push({ id: row.id, kind: row.kind }); });
    const ev = { run_id: null, task_id: null, session_id: null, ts: 1800000000000, kind: 'tick.gap' as const, payload: { gap_ms: 20000, extended: true } };
    expect(() => r!.services.deps.db.tx((t) => { t.insertEvent(ev); throw new Error('rollback'); })).toThrow('rollback');
    expect(got).toEqual([]);
    const id = r.services.deps.db.tx((t) => t.insertEvent(ev));
    expect(got).toEqual([{ id, kind: 'tick.gap' }]);
    off();
  });

  it('the engine starts on the empty store: it takes the lock file with this pid and stop() releases it', async () => {
    r = await makeRealServices();
    await r.services.engine.start();
    expect(readFileSync(join(r.home, 'service.lock'), 'utf8')).toContain(String(process.pid));
    await r.services.engine.stop();
    expect(existsSync(join(r.home, 'service.lock'))).toBe(false);
  });

  it('serves the OpenAPI document at /v1/openapi.yaml behind the token', async () => {
    r = await makeRealServices();
    const ok = await r.get('/v1/openapi.yaml');
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain('operationId');
    const anon = await fetch(`http://127.0.0.1:${r.port}/v1/openapi.yaml`);
    expect(anon.status).toBe(401);
  });
});
