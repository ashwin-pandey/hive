import { describe, expect, it } from 'vitest';
import type { ExitOpsDeps, Exec, ExecOptions, ExecResult } from '@orch/core/ports';
import type { ContractCheck, ExitContract, TaskId } from '@orch/core/types';
import { buildAgentEnv } from '@orch/core/build-agent-env';
import { createRunContract } from '../src/create-run-contract';

const TASK: TaskId = 'r-aaaaaa.t3';
const processEnv = { PATH: '/x', HOME: '/Users/a', GH_TOKEN: 'tok', GITHUB_TOKEN: 'tok2', SSH_AUTH_SOCK: '/s', CLAUDE_CONFIG_DIR: '/c' };
const res = (over: Partial<ExecResult> = {}): ExecResult => ({ exitCode: 0, signal: null, stdout: 'ok\n', stderr: '', timedOut: false, truncated: false, durationMs: 5, ...over });
const chk = (id: string, argv: string[], over: Partial<ContractCheck> = {}): ContractCheck => ({ id, label: `Label ${id}`, argv, expect: { exit: 0 }, timeout_s: 60, ...over });
const contract = (...checks: ContractCheck[]): ExitContract => ({ scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks });

function harness(results: Array<ExecResult | Error>, extra: Partial<ExitOpsDeps> = {}) {
  const log: string[] = [];
  const calls: Array<{ argv: string[]; opts: ExecOptions | undefined }> = [];
  let inFlight = 0, maxInFlight = 0, i = 0;
  const exec: Exec = {
    async run(argv, opts) {
      const r = results[i++]!;
      calls.push({ argv: [...argv], opts });
      log.push('start ' + argv.join(' '));
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      log.push('end ' + argv.join(' '));
      if (r instanceof Error) throw r;
      return r;
    },
  };
  const deps: ExitOpsDeps = { exec, worktreePath: (t) => `/w/${t}`, processEnv, execDir: '/usr/local/n/bin', extraPath: ['/pnpm'], ...extra };
  return { run: createRunContract(deps), log, calls, maxInFlight: () => maxInFlight };
}

describe('createRunContract', () => {
  it('returns one contract row per check, in order, with all fields', async () => {
    const h = harness([res({ stdout: 'a\n', durationMs: 7 }), res({ exitCode: 1, stdout: 'b\n', durationMs: 9 })]);
    const rows = await h.run(TASK, contract(chk('one', ['x']), chk('two', ['y'])));
    expect(rows).toEqual([
      { kind: 'contract', check_id: 'one', label: 'Label one', status: 'pass', exit_code: 0, duration_ms: 7, output_tail: 'a' },
      { kind: 'contract', check_id: 'two', label: 'Label two', status: 'fail', exit_code: 1, duration_ms: 9, output_tail: 'b\n[expected exit 0, got 1]' },
    ]);
  });

  it('runs checks one at a time in array order', async () => {
    const h = harness([res(), res(), res()]);
    await h.run(TASK, contract(chk('a', ['a']), chk('b', ['b']), chk('c', ['c'])));
    expect(h.log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
    expect(h.maxInFlight()).toBe(1);
  });

  it('runs every check even after a failure, a timeout or a spawn error, and never reruns one', async () => {
    const h = harness([res({ exitCode: 1 }), res({ exitCode: null, timedOut: true }), new Error('spawn nope ENOENT'), res()]);
    const rows = await h.run(TASK, contract(chk('a', ['a']), chk('b', ['b']), chk('c', ['c']), chk('d', ['d'])));
    expect(rows.map((r) => r.status)).toEqual(['fail', 'timeout', 'error', 'pass']);
    expect(h.calls).toHaveLength(4);
  });

  it('uses the task worktree as cwd, the argv unchanged and timeout_s in milliseconds', async () => {
    const h = harness([res()]);
    await h.run(TASK, contract(chk('a', ['pnpm', 'exec', 'vitest', 'run', 'test/a.test.ts'], { timeout_s: 90 })));
    expect(h.calls[0]!.argv).toEqual(['pnpm', 'exec', 'vitest', 'run', 'test/a.test.ts']);
    expect(h.calls[0]!.opts!.cwd).toBe('/w/r-aaaaaa.t3');
    expect(h.calls[0]!.opts!.timeoutMs).toBe(90000);
    expect(h.calls[0]!.opts!.maxOutputBytes).toBe(1048576);
  });

  it('uses the agent environment: the allow-list only', async () => {
    const h = harness([res()]);
    await h.run(TASK, contract(chk('a', ['x'])));
    const env = h.calls[0]!.opts!.env!;
    expect(env).toEqual(buildAgentEnv({ processEnv, execDir: '/usr/local/n/bin', extraPath: ['/pnpm'] }));
    expect('GH_TOKEN' in env).toBe(false);
    expect('GITHUB_TOKEN' in env).toBe(false);
    expect('SSH_AUTH_SOCK' in env).toBe(false);
    expect('CLAUDE_CONFIG_DIR' in env).toBe(false);
    expect(env.CI).toBe('1');
    expect(env.GIT_CONFIG_GLOBAL).toBe('/dev/null');
  });

  it('falls back to defaultTimeoutS (default 300) when a check has no timeout_s', async () => {
    const noTimeout = { id: 'a', label: 'l', argv: ['x'], expect: { exit: 0 } } as unknown as ContractCheck;
    const h1 = harness([res()]);
    await h1.run(TASK, contract(noTimeout));
    expect(h1.calls[0]!.opts!.timeoutMs).toBe(300000);
    const h2 = harness([res()], { defaultTimeoutS: 45, maxOutputBytes: 2048 });
    await h2.run(TASK, contract(noTimeout));
    expect(h2.calls[0]!.opts!.timeoutMs).toBe(45000);
    expect(h2.calls[0]!.opts!.maxOutputBytes).toBe(2048);
  });

  it('returns an empty list for a contract without checks', async () => {
    const h = harness([]);
    expect(await h.run(TASK, contract())).toEqual([]);
    expect(h.calls).toHaveLength(0);
  });
});
