import type { Exec, ExecOptions, ExecResult } from '@orch/core/ports';
import { result } from './fake-exec';

export const GIT_PREFIX = 'git -c core.hooksPath=/dev/null -c gc.auto=0 ';
export type Reply = Partial<ExecResult> | Error | ((argv: string[], n: number) => Partial<ExecResult> | Error);
export interface Route { when: string | RegExp | ((argv: string[]) => boolean); reply: Reply; times?: number }

function matches(r: Route, argv: string[]): boolean {
  const line = argv.join(' ');
  if (typeof r.when === 'string') return line.includes(r.when);
  if (r.when instanceof RegExp) return r.when.test(line);
  return r.when(argv);
}

/** Exec that answers by pattern. The first route that matches (and has uses left) answers; no route means exit 0 with empty output. */
export function makeRouteExec(routes: Route[] = []) {
  const calls: Array<{ argv: string[]; opts: ExecOptions | undefined }> = [];
  const used = new Map<Route, number>();
  const exec: Exec = {
    async run(argv, opts) {
      calls.push({ argv: [...argv], opts });
      for (const r of routes) {
        const n = used.get(r) ?? 0;
        if (r.times !== undefined && n >= r.times) continue;
        if (!matches(r, [...argv])) continue;
        used.set(r, n + 1);
        const rep = typeof r.reply === 'function' ? r.reply([...argv], n) : r.reply;
        if (rep instanceof Error) throw rep;
        return result(rep);
      }
      return result({});
    },
  };
  /** Every command as one string, with the leading GIT block removed. */
  const cmds = (): string[] => calls.map((c) => { const l = c.argv.join(' '); return l.startsWith(GIT_PREFIX) ? l.slice(GIT_PREFIX.length) : l; });
  return { exec, calls, cmds };
}
