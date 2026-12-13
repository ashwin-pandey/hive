import type { Exec, ExecOptions, ExecResult } from '@orch/core/ports';

export type Scripted = Partial<ExecResult> | Error;
export interface FakeCall { argv: string[]; opts: ExecOptions | undefined }

export function result(over: Partial<ExecResult> = {}): ExecResult {
  return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, truncated: false, durationMs: 1, ...over };
}

/** Scripted `Exec`: each call takes the next entry of `queue` (an Error entry makes `run` reject); an empty queue returns exit 0. */
export function makeFakeExec(queue: Scripted[] = []): Exec & { calls: FakeCall[]; queue: Scripted[] } {
  const calls: FakeCall[] = [];
  return {
    calls,
    queue,
    async run(argv, opts) {
      calls.push({ argv: [...argv], opts });
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return result(next ?? {});
    },
  };
}

/** Minimal in-memory `Fs` for unit tests of the runner and the fast-test step. */
export function makeMemFs(files: Record<string, { data?: string; mtimeMs?: number }> = {}) {
  const state = new Map(Object.entries(files));
  const removed: string[] = [];
  const mkdirs: string[] = [];
  return {
    removed,
    mkdirs,
    state,
    async readFile(p: string) { const f = state.get(p); if (!f) throw new Error('ENOENT ' + p); return f.data ?? ''; },
    async writeFile(p: string, d: string) { state.set(p, { data: d, mtimeMs: 0 }); },
    async appendFile(p: string, d: string) { state.set(p, { data: (state.get(p)?.data ?? '') + d, mtimeMs: 0 }); },
    async exists(p: string) { return state.has(p); },
    async mkdir(p: string) { mkdirs.push(p); },
    async readdir() { return []; },
    async rm(p: string) { removed.push(p); state.delete(p); },
    async rename(a: string, b: string) { const f = state.get(a); if (f) { state.set(b, f); state.delete(a); } },
    async stat(p: string) { const f = state.get(p); if (!f) throw new Error('ENOENT ' + p); return { size: (f.data ?? '').length, mtimeMs: f.mtimeMs ?? 0, isDirectory: false }; },
  };
}
