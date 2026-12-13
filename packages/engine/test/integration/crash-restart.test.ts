import { describe, it, expect, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Config } from '@orch/core/ports';
import { makeOrchPaths } from '@orch/core/make-orch-paths';
import { createDb, type StoreDb } from '@orch/store/create-db';
import { createNodeExec } from '@orch/git/exec/node-exec';
import { createNodeFs } from '@orch/git/exec/node-fs';
import { makeAccount, makeProfile, makeRun, makeSession, makeTask } from '../../../store/test/helpers/fixtures';
import { composeEngineDeps } from '../../src/node-ports/compose-engine-deps';
import { createNodeClock } from '../../src/node-ports/create-node-clock';
import { createNodeRng } from '../../src/node-ports/create-node-rng';
import { createNodeTimers } from '../../src/node-ports/create-node-timers';
import { createEngine } from '../../src/create-engine';

const defaults = JSON.parse(readFileSync(new URL('../../../core/src/config.defaults.json', import.meta.url), 'utf8')) as Config;
const RUN = 'r-4kx9m2';
const T1 = `${RUN}.t1`;
const S1 = 's_abcd2345';
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const c of cleanups.splice(0).reverse()) await c(); });

const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function waitDead(pid: number): Promise<boolean> { for (let i = 0; i < 100; i++) { if (!alive(pid)) return true; await sleepMs(30); } return false; }

/** A shell script named `claude` whose process stays alive and whose command line contains "stream-json". */
function fakeClaude(dir: string): string {
  const p = join(dir, 'claude');
  writeFileSync(p, '#!/bin/sh\nsleep 300 &\nwait\n');
  chmodSync(p, 0o755);
  return p;
}
function orphan(bin: string): number {
  const c = spawn(bin, ['--output-format', 'stream-json'], { detached: true, stdio: 'ignore' });
  c.unref();
  cleanups.push(() => { try { process.kill(-c.pid!, 'SIGKILL'); } catch { /* gone */ } });
  return c.pid!;
}

function boot(home: string, claudeBin: string, serviceName = 'orch') {
  const config: Config = { ...defaults, home };
  mkdirSync(home, { recursive: true });
  const db: StoreDb = createDb(join(home, 'orch.db'));
  const fs = createNodeFs();
  const lines: string[] = [];
  const log = { debug: () => undefined, info: (m: string) => { lines.push(m); }, warn: (m: string) => { lines.push(m); }, error: (m: string) => { lines.push(m); } };
  const deps = composeEngineDeps({
    db, clock: createNodeClock(), rng: createNodeRng(), fs, exec: createNodeExec(), log, timers: createNodeTimers(), sleep: async () => undefined,
    config, paths: makeOrchPaths(home), claudeBin, scenariosDir: join(home, 'scenarios'), scratchDir: join(home, 'scratch'),
    processEnv: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home }, execDir: join(process.execPath, '..'),
    prompts: { data: { templates: { planner: '', plan_review: '', plan_revise: '', builder: '', qa: '' }, table: new Map() }, universalDefault: '' },
  });
  const engine = createEngine(deps, { serviceName });
  cleanups.push(async () => { await engine.stop().catch(() => undefined); try { db.close(); } catch { /* closed */ } });
  return { db, engine, lines };
}

/** Seeds a paused run with task t1 `building` and session s1 `running` with the given pid; the run is paused so the tick dispatches nothing. */
function seed(db: StoreDb, pid: number | null, taskState: 'building' | 'qa' = 'building', role: 'builder' | 'qa' = 'builder'): void {
  db.tx((t) => {
    t.insertAccount(makeAccount({ id: 'a_abc123', provider: 'fake', config_dir: '/x' }));
    t.insertProfile(makeProfile({ roles: ['builder', 'qa'] }));
    t.insertRun(makeRun({ state: 'paused', pause_reason: 'user' }));
    t.insertTasks([makeTask(1, { state: taskState })]);
    t.insertSession(makeSession({ id: S1, state: 'running', role, pid }));
  });
}
const home = (): string => { const h = mkdtempSync(join(tmpdir(), 'orch-crash-')); cleanups.push(() => rmSync(h, { recursive: true, force: true })); return h; };

describe('restart reconcile with real processes (engine-spec 16, rows R1 R2 R8)', () => {
  it('R1: a live orphan that is ours is killed (whole group) and the build is reaped back to ready', async () => {
    const h = home();
    const bin = fakeClaude(h);
    const pid = orphan(bin);
    await sleepMs(300);
    const first = boot(h, bin);
    seed(first.db, pid);
    first.db.close();
    const second = boot(h, bin);
    await second.engine.start();
    const s = second.db.read.getSession(S1 as never)!;
    const t = second.db.read.getTask(T1 as never)!;
    expect(await waitDead(pid)).toBe(true);
    expect(s).toMatchObject({ state: 'closed', outcome: 'crashed', exit_reason: 'reaped' });
    expect(t.state).toBe('ready');
    expect(t.last_failure).toBe('Session was interrupted by a service restart.');
    expect(t.attempt).toBe(0);
    expect(t.infra_attempt).toBe(0);
  });

  it('R2: a dead pid gives the identical result without killing anything', async () => {
    const h = home();
    const bin = fakeClaude(h);
    const done = spawn('true', [], { stdio: 'ignore' });
    await new Promise((r) => done.on('close', r));
    const first = boot(h, bin);
    seed(first.db, done.pid!);
    first.db.close();
    const second = boot(h, bin);
    await second.engine.start();
    expect(second.db.read.getSession(S1 as never)).toMatchObject({ state: 'closed', outcome: 'crashed', exit_reason: 'reaped' });
    expect(second.db.read.getTask(T1 as never)!.state).toBe('ready');
  });

  it('a live process that is NOT ours (reused pid) is never signalled, its session is still reaped', async () => {
    const h = home();
    const bin = fakeClaude(h);
    const other = spawn('sleep', ['300'], { detached: true, stdio: 'ignore' });
    other.unref();
    cleanups.push(() => { try { process.kill(-other.pid!, 'SIGKILL'); } catch { /* gone */ } });
    const first = boot(h, bin);
    seed(first.db, other.pid!);
    first.db.close();
    const second = boot(h, bin);
    await second.engine.start();
    expect(second.db.read.getSession(S1 as never)).toMatchObject({ state: 'closed', exit_reason: 'reaped' });
    await sleepMs(300);
    expect(alive(other.pid!)).toBe(true);
  });

  it('R8: a QA session reaped at restart leaves the task in qa (redispatched by the tick, nothing consumed)', async () => {
    const h = home();
    const bin = fakeClaude(h);
    const first = boot(h, bin);
    seed(first.db, null, 'qa', 'qa');
    first.db.close();
    const second = boot(h, bin);
    await second.engine.start();
    const t = second.db.read.getTask(T1 as never)!;
    expect(t.state).toBe('qa');
    expect(t.infra_attempt).toBe(0);
    expect(second.db.read.getSession(S1 as never)).toMatchObject({ state: 'closed', exit_reason: 'reaped' });
  });
});

describe('lock file at start (engine-spec 16 step 0)', () => {
  it('a lock held by a live process whose command line contains the service name refuses the start', async () => {
    const h = home();
    const bin = fakeClaude(h);
    const pid = orphan(bin);
    await sleepMs(300);
    writeFileSync(join(h, 'service.lock'), String(pid));
    const e = boot(h, bin, 'claude');
    await expect(e.engine.start()).rejects.toThrow(`already running with pid ${pid}`);
    expect(readFileSync(join(h, 'service.lock'), 'utf8')).toBe(String(pid));
  });

  it('a stale lock (dead pid) is replaced by this process pid; stop() removes the file', async () => {
    const h = home();
    const bin = fakeClaude(h);
    writeFileSync(join(h, 'service.lock'), '999999');
    const e = boot(h, bin);
    await e.engine.start();
    expect(readFileSync(join(h, 'service.lock'), 'utf8')).toBe(String(process.pid));
    await e.engine.stop();
    expect(existsSync(join(h, 'service.lock'))).toBe(false);
  });
});
