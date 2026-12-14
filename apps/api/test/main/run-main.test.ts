import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runMain, type MainHandle } from '../../src/run-main';

const root = resolve(process.cwd(), '../..');
const homes: string[] = [];
let handle: MainHandle | null = null;
afterEach(async () => { await handle?.stop(); handle = null; for (const h of homes.splice(0)) rmSync(h, { recursive: true, force: true }); });

function start(env: Record<string, string> = {}) {
  const home = mkdtempSync(join(tmpdir(), 'orch-main-'));
  homes.push(home);
  const out: string[] = [];
  const p = runMain({
    env: { ORCH_HOME: home, ORCH_PORT: '0', PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, ...env },
    repoRoot: root, print: (l) => { out.push(l); },
  });
  return { home, out, p };
}

describe('runMain', () => {
  it('starts the engine and the server on ORCH_PORT=0 and prints exactly one plain URL with the real port, no token', async () => {
    const { out, p } = start();
    handle = await p;
    expect(out).toHaveLength(1);
    const m = out[0]!.match(/^Orchestrator ready: http:\/\/127\.0\.0\.1:(\d+)\/$/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(handle.port);
    expect(handle.port).toBeGreaterThan(0);
  });

  it('needs no token locally: the console and API answer without one', async () => {
    const { p } = start();
    handle = await p;
    const h = (path: string) => fetch(`http://127.0.0.1:${handle!.port}${path}`);
    expect((await h('/v1/health')).status).toBe(200);
    expect((await h('/v1/openapi.yaml')).status).toBe(200);
    expect((await h('/v1/runs')).status).toBe(200);
  });

  it('ORCH_REQUIRE_TOKEN=1 brings the launch token back: ?t= sets the cookie, no token is 401', async () => {
    const { out, p } = start({ ORCH_REQUIRE_TOKEN: '1' });
    handle = await p;
    const url = out[0]!.replace('Orchestrator ready: ', '');
    const token = new URL(url).searchParams.get('t')!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const launch = await fetch(url, { redirect: 'manual' });
    expect(launch.status).toBe(302);
    expect(launch.headers.get('set-cookie')).toBe(`orch_token=${token}; HttpOnly; SameSite=Strict; Path=/`);
    const h = (path: string, headers: Record<string, string> = {}) => fetch(`http://127.0.0.1:${handle!.port}${path}`, { headers });
    expect((await h('/v1/openapi.yaml', { 'X-Orch-Token': token })).status).toBe(200);
    expect((await h('/v1/runs')).status).toBe(401);
  });

  it('stop() closes the listener: the port refuses connections afterwards', async () => {
    const { p } = start();
    handle = await p;
    const port = handle.port;
    await handle.stop();
    handle = null;
    await expect(fetch(`http://127.0.0.1:${port}/v1/health`)).rejects.toBeInstanceOf(Error);
  });
});
