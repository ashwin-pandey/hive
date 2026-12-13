import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createFakeDb } from './fake-db';
import { createFakeEngine } from './fake-engine';
import { NOW } from './rows';

export const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ'; // 43 characters of the base64url alphabet
export const PORT = 8787;
export const HOST = '127.0.0.1:8787';

/** Virtual-time scheduler behind both `timers` (setTimeout) and `intervals` (setInterval). advance(ms) fires what is due, in time order. */
export function createFakeScheduler() {
  let now = 0;
  let seq = 0;
  const jobs: Array<{ id: number; at: number; every: number | null; fn: () => void; cleared: boolean }> = [];
  const add = (fn: () => void, ms: number, every: number | null) => {
    const job = { id: seq++, at: now + ms, every, fn, cleared: false };
    jobs.push(job);
    return { clear: () => { job.cleared = true; } };
  };
  return {
    timers: { setTimeout: (fn: () => void, ms: number) => add(fn, ms, null) },
    intervals: { setInterval: (fn: () => void, ms: number) => add(fn, ms, ms) },
    /** Number of timers and intervals that are not cleared and not yet fired (one-shot). */
    pending: () => jobs.filter((j) => !j.cleared).length,
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = jobs.filter((j) => !j.cleared && j.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        now = due.at;
        if (due.every === null) due.cleared = true; else due.at += due.every;
        due.fn();
      }
      now = end;
    },
  };
}

/** Small real implementations of the three core graph functions, enough for plan validation tests. */
export const fakeGraph = {
  detectCycles(nodes: Array<{ n: number; deps: number[] }>): number[][] {
    const ids = new Set(nodes.map((x) => x.n));
    const adj = new Map(nodes.map((x) => [x.n, x.deps.filter((d) => ids.has(d))]));
    const reach = (from: number, to: number, seen = new Set<number>()): boolean => {
      for (const d of adj.get(from) ?? []) { if (d === to) return true; if (!seen.has(d)) { seen.add(d); if (reach(d, to, seen)) return true; } }
      return false;
    };
    const comps: number[][] = [];
    const done = new Set<number>();
    for (const n of [...ids].sort((a, b) => a - b)) {
      if (done.has(n) || !reach(n, n)) continue;
      const comp = [...ids].filter((m) => m === n || (reach(n, m) && reach(m, n))).sort((a, b) => a - b);
      comp.forEach((c) => done.add(c));
      comps.push(comp);
    }
    return comps;
  },
  unknownDeps(nodes: Array<{ n: number; deps: number[] }>): Array<{ n: number; dep: number }> {
    const ids = new Set(nodes.map((x) => x.n));
    return nodes.flatMap((x) => x.deps.filter((d) => !ids.has(d)).map((dep) => ({ n: x.n, dep }))).sort((a, b) => a.n - b.n || a.dep - b.dep);
  },
  /** Reports an 'overlap' when two tasks share an identical allow glob and neither depends on the other. */
  overlapCheck(input: { tasks: Array<{ n: number; deps: number[]; allow: string[]; owns_shared: string[] }> }): Array<{ kind: string; tasks: number[]; globs: string[] }> {
    const out: Array<{ kind: string; tasks: number[]; globs: string[] }> = [];
    const t = input.tasks;
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
      const a = t[i]!, b = t[j]!;
      if (a.deps.includes(b.n) || b.deps.includes(a.n)) continue;
      const shared = a.allow.filter((g) => b.allow.includes(g));
      if (shared.length > 0) out.push({ kind: 'overlap', tasks: [a.n, b.n], globs: shared });
    }
    return out;
  },
};

export function makeDeps(overrides: Record<string, unknown> = {}): any {
  const clockState = { now: NOW, mono: 1000 };
  const sched = createFakeScheduler();
  const logLines: Array<{ level: string; msg: string; fields?: unknown }> = [];
  const log = {
    debug: (msg: string, fields?: unknown) => logLines.push({ level: 'debug', msg, fields }),
    info: (msg: string, fields?: unknown) => logLines.push({ level: 'info', msg, fields }),
    warn: (msg: string, fields?: unknown) => logLines.push({ level: 'warn', msg, fields }),
    error: (msg: string, fields?: unknown) => logLines.push({ level: 'error', msg, fields }),
  };
  let rngCounter = 0;
  const mkdirs: string[] = [];
  const fs = { mkdir: async (p: string) => { mkdirs.push(p); } };
  const published: unknown[] = [];
  const subscribers = new Set<(row: unknown) => void>();
  const broadcaster = {
    publish: (row: unknown) => { published.push(row); for (const s of subscribers) s(row); },
    subscribe: (fn: (row: unknown) => void) => { subscribers.add(fn); return () => { subscribers.delete(fn); }; },
    count: () => subscribers.size,
  };
  const config = JSON.parse(readFileSync(resolve(process.cwd(), '../../packages/core/src/config.defaults.json'), 'utf8'));
  const deps: any = {
    db: createFakeDb(),
    engine: createFakeEngine(),
    clock: { now: () => clockState.now, mono: () => clockState.mono },
    rng: { nextInt: (max: number) => (rngCounter++) % max },
    fs,
    log,
    timers: sched.timers,
    intervals: sched.intervals,
    config,
    paths: { accountConfigDir: (id: string) => `/home/.orch/accounts/${id}/claude` },
    graph: fakeGraph,
    broadcaster,
    token: TOKEN,
    getPort: () => PORT,
    webRoot: null,
    version: '1.0.0',
    schemaVersion: 1,
    startedMono: 1000,
    ...overrides,
  };
  deps.test = { clockState, sched, logLines, mkdirs, published };
  return deps;
}
