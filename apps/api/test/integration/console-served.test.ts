import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { makeRealServices, type RealServices } from '../helpers/real-services';

const dist = resolve(process.cwd(), '../web/dist');
let r: RealServices | null = null;
afterEach(async () => { await r?.close(); r = null; });

describe('the built console served by the API (run after "vite build" of @orch/web)', () => {
  it('the web build output exists', () => {
    expect(existsSync(join(dist, 'index.html'))).toBe(true);
  });

  it('the launch URL sets the cookie and the cookie then loads index.html and every asset it references with a sensible content type', async () => {
    r = await makeRealServices({ webRoot: dist });
    const base = `http://127.0.0.1:${r.port}`;
    const launch = await fetch(`${base}/?t=${r.token}`, { redirect: 'manual' });
    expect(launch.status).toBe(302);
    const cookie = `orch_token=${r.token}`;
    const index = await fetch(base + '/', { headers: { Cookie: cookie } });
    expect(index.status).toBe(200);
    expect(index.headers.get('content-type')).toBe('text/html; charset=utf-8');
    const html = await index.text();
    expect(html).toBe(readFileSync(join(dist, 'index.html'), 'utf8'));
    const refs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]!);
    expect(refs.length).toBeGreaterThanOrEqual(2);
    for (const ref of refs) {
      const res = await fetch(base + ref, { headers: { Cookie: cookie } });
      expect(res.status).toBe(200);
      const type = res.headers.get('content-type') ?? '';
      expect(ref.endsWith('.js') ? /javascript/.test(type) : ref.endsWith('.css') ? /css/.test(type) : true).toBe(true);
      expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0);
    }
  });

  it('console routes (/runs, /runs/<id>, /settings/accounts) return index.html with the cookie and 401 without', async () => {
    r = await makeRealServices({ webRoot: dist });
    const base = `http://127.0.0.1:${r.port}`;
    for (const p of ['/runs', '/runs/r-4kx9m2', '/runs/r-4kx9m2/plan', '/settings/accounts']) {
      expect((await fetch(base + p, { headers: { Cookie: `orch_token=${r.token}` } })).status).toBe(200);
      expect((await fetch(base + p)).status).toBe(401);
    }
  });
});
