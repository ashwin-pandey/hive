// In-memory process table for tests. Pids are positive numbers; a negative pid addresses a process group
// and is resolved through its absolute value, as the engine's ProcessOps contract describes.
import type { ProcessOps } from '../engine-state';

export interface FakeProc extends ProcessOps {
  /** Every successful SIGTERM/SIGKILL, with the pid exactly as it was passed (sign kept). */
  kills: Array<{ pid: number; signal: 0 | 'SIGTERM' | 'SIGKILL' }>;
  /** Every sleep(ms) call, in order. */
  sleeps: number[];
  /** Pids that currently exist. */
  alive: Set<number>;
  /** Pids that survive SIGTERM and die only on SIGKILL. */
  stubborn: Set<number>;
}

export function createFakeProc(alivePids: number[] = []): FakeProc {
  const alive = new Set<number>(alivePids);
  const stubborn = new Set<number>();
  const kills: FakeProc['kills'] = [];
  const sleeps: number[] = [];

  const esrch = (p: number): Error =>
    Object.assign(new Error(`ESRCH: no such process ${p}`), { code: 'ESRCH' });

  return {
    kills,
    sleeps,
    alive,
    stubborn,

    kill(pid: number, signal: 0 | 'SIGTERM' | 'SIGKILL'): void {
      const p = Math.abs(pid);
      if (!alive.has(p)) throw esrch(p);
      if (signal === 0) return;
      kills.push({ pid, signal });
      if (signal === 'SIGTERM' && stubborn.has(p)) return;
      alive.delete(p);
    },

    async sleep(ms: number): Promise<void> {
      sleeps.push(ms);
    },
  };
}
