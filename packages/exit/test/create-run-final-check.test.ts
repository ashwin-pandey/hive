import { describe, expect, it } from 'vitest';
import type { ExitOpsDeps, Exec, ExecOptions, ExecResult } from '@orch/core/ports';
import { buildAgentEnv } from '@orch/core/build-agent-env';
import { createRunFinalCheck } from '../src/create-run-final-check';

const processEnv = { PATH: '/x', HOME: '/Users/a', GH_TOKEN: 'tok' };
const res = (over: Partial<ExecResult> = {}): ExecResult => ({ exitCode: 0, signal: null, stdout: 'all green\n', stderr: '', timedOut: false, truncated: false, durationMs: 3000, ...over });

function make(result: ExecResult | Error, extra: Partial<ExitOpsDeps> = {}) {
  const calls: Array<{ argv: string[]; opts: ExecOptions | undefined }> = [];
  const exec: Exec = { async run(argv, opts) { calls.push({ argv: [...argv], opts }); if (result instanceof Error) throw result; return result; } };
  const deps: ExitOpsDeps = { exec, worktreePath: () => '/unused', processEnv, execDir: '/e', extraPath: [], ...extra };
  return { run: createRunFinalCheck(deps), calls };
}

describe('createRunFinalCheck', () => {
  it('returns a pass row of kind final', async () => {
    const m = make(res());
    expect(await m.run('/w/r-aaaaaa/merge', ['pnpm', 'test'], 900)).toEqual({
      kind: 'final', check_id: 'final', label: 'Full test suite', status: 'pass', exit_code: 0, duration_ms: 3000, output_tail: 'all green',
    });
  });

  it('runs the argv in the given cwd with timeoutS in milliseconds and the agent env', async () => {
    const m = make(res());
    await m.run('/w/r-aaaaaa/merge', ['pnpm', 'test'], 900);
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0]!.argv).toEqual(['pnpm', 'test']);
    expect(m.calls[0]!.opts).toEqual({
      cwd: '/w/r-aaaaaa/merge',
      env: buildAgentEnv({ processEnv, execDir: '/e', extraPath: [] }),
      timeoutMs: 900000,
      maxOutputBytes: 1048576,
    });
  });

  it('expects exit 0: any other code fails', async () => {
    const m = make(res({ exitCode: 2, stdout: 'x\n', stderr: 'bad\n' }));
    expect(await m.run('/c', ['t'], 10)).toMatchObject({ status: 'fail', exit_code: 2, output_tail: 'x\n--- stderr ---\nbad\n[expected exit 0, got 2]' });
  });

  it('reports a timeout and a spawn failure as rows, never as a rejection', async () => {
    const t = make(res({ exitCode: null, timedOut: true, stdout: '', durationMs: 10000 }));
    expect(await t.run('/c', ['t'], 10)).toMatchObject({ kind: 'final', status: 'timeout', output_tail: '[timed out after 10s]' });
    const s = make(new Error('spawn pnpm ENOENT'));
    expect(await s.run('/c', ['pnpm'], 10)).toMatchObject({ status: 'error', exit_code: null, duration_ms: 0, output_tail: '[spawn failed: spawn pnpm ENOENT]' });
  });

  it('honours maxOutputBytes from the deps', async () => {
    const m = make(res({ truncated: true }), { maxOutputBytes: 512 });
    const row = await m.run('/c', ['t'], 10);
    expect(row.output_tail).toBe('all green\n[output truncated at 512 bytes]');
    expect(m.calls[0]!.opts!.maxOutputBytes).toBe(512);
  });
});
