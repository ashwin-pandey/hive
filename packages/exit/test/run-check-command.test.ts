import { describe, expect, it } from 'vitest';
import type { Exec, ExecOptions, ExecResult } from '@orch/core/ports';
import { runCheckCommand } from '../src/run-check-command';

const res = (over: Partial<ExecResult> = {}): ExecResult => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, truncated: false, durationMs: 0, ...over });
function fakeExec(result: ExecResult | Error) {
  const calls: Array<{ argv: string[]; opts: ExecOptions | undefined }> = [];
  const exec: Exec = {
    async run(argv, opts) {
      calls.push({ argv: [...argv], opts });
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return { exec, calls };
}
const ENV = { PATH: '/bin', CI: '1' };
const spec = (over: Record<string, unknown> = {}) => ({
  kind: 'contract' as const, check_id: 'unit', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, cwd: '/w/r-aaaaaa/r-aaaaaa.t1', timeoutS: 60, ...over,
});
const run = (result: ExecResult | Error, over: Record<string, unknown> = {}) => {
  const f = fakeExec(result);
  return runCheckCommand({ exec: f.exec, env: ENV, maxOutputBytes: 1048576 }, spec(over)).then((row) => ({ row, calls: f.calls }));
};
const head = { kind: 'contract', check_id: 'unit', label: 'Unit tests' };

describe('runCheckCommand: spec examples 16 to 24', () => {
  it('16: pass', async () => {
    expect((await run(res({ stdout: 'ok 3 tests\n', durationMs: 1200 }))).row).toEqual({ ...head, status: 'pass', exit_code: 0, duration_ms: 1200, output_tail: 'ok 3 tests' });
  });
  it('17: fail with stderr and marker', async () => {
    const { row } = await run(res({ exitCode: 1, stdout: 'FAIL a\n', stderr: 'boom\n', durationMs: 800 }));
    expect(row).toEqual({ ...head, status: 'fail', exit_code: 1, duration_ms: 800, output_tail: 'FAIL a\n--- stderr ---\nboom\n[expected exit 0, got 1]' });
  });
  it('18: timeout', async () => {
    const { row } = await run(res({ exitCode: null, signal: 'SIGTERM', timedOut: true, durationMs: 60010 }));
    expect(row).toEqual({ ...head, status: 'timeout', exit_code: null, duration_ms: 60010, output_tail: '[timed out after 60s]' });
  });
  it('19: stdout_contains missing', async () => {
    const { row } = await run(res({ stdout: 'all fine\n' }), { expect: { stdout_contains: 'PASS' } });
    expect(row).toMatchObject({ status: 'fail', exit_code: 0, output_tail: 'all fine\n[stdout does not contain "PASS"]' });
  });
  it('20: invalid regex', async () => {
    let msg = '';
    try { new RegExp('(', 'm'); } catch (e) { msg = (e as Error).message; }
    const { row } = await run(res({ stdout: 'x\n' }), { expect: { stdout_regex: '(' } });
    expect(row).toMatchObject({ status: 'error', exit_code: 0, output_tail: `x\n[invalid stdout_regex: ${msg}]` });
  });
  it('21: spawn failure', async () => {
    const { row } = await run(new Error('spawn pnpm ENOENT'));
    expect(row).toEqual({ ...head, status: 'error', exit_code: null, duration_ms: 0, output_tail: '[spawn failed: spawn pnpm ENOENT]' });
  });
  it('22: killed by a signal', async () => {
    const { row } = await run(res({ exitCode: null, signal: 'SIGKILL', stdout: 'partial\n' }));
    expect(row).toMatchObject({ status: 'error', exit_code: null, output_tail: 'partial\n[killed by signal SIGKILL]' });
  });
  it('23: expected exit 2', async () => {
    const { row } = await run(res({ exitCode: 2, stdout: 'bad input\n' }), { expect: { exit: 2 } });
    expect(row).toMatchObject({ status: 'pass', exit_code: 2, output_tail: 'bad input' });
  });
  it('24: regex with the m flag', async () => {
    const { row } = await run(res({ stdout: 'x\ntotal: 12\n' }), { expect: { exit: 0, stdout_regex: '^total: [0-9]+$' } });
    expect(row.status).toBe('pass');
  });
});

describe('runCheckCommand: process call and row fields', () => {
  it('passes argv unchanged and the exact options, with no stdin', async () => {
    const { calls } = await run(res(), { argv: ['node', '-e', 'console.log("a b")', '*.ts', '$HOME'] });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.argv).toEqual(['node', '-e', 'console.log("a b")', '*.ts', '$HOME']);
    expect(calls[0]!.opts).toEqual({ cwd: '/w/r-aaaaaa/r-aaaaaa.t1', env: ENV, timeoutMs: 60000, maxOutputBytes: 1048576 });
    expect('stdin' in calls[0]!.opts!).toBe(false);
  });
  it('uses kind, check_id and label from the spec (final check)', async () => {
    const { row } = await run(res({ stdout: 'ok\n' }), { kind: 'final', check_id: 'final', label: 'Full test suite' });
    expect(row).toMatchObject({ kind: 'final', check_id: 'final', label: 'Full test suite', status: 'pass' });
  });
  it('adds the truncation marker with the configured byte limit', async () => {
    const f = fakeExec(res({ stdout: 'x\n', truncated: true }));
    const row = await runCheckCommand({ exec: f.exec, env: ENV, maxOutputBytes: 4096 }, spec());
    expect(row.output_tail).toBe('x\n[output truncated at 4096 bytes]');
    expect(f.calls[0]!.opts!.maxOutputBytes).toBe(4096);
  });
  it('cleans the output with tailOutput (colors removed, last 200 lines)', async () => {
    const out = Array.from({ length: 250 }, (_, i) => `l${i}`).join('\n') + '\n';
    const { row } = await run(res({ stdout: '\u001b[31m' + out }));
    const lines = row.output_tail.split('\n');
    expect(lines).toHaveLength(200);
    expect(lines[0]).toBe('l50');
    expect(row.output_tail).not.toContain('\u001b');
  });
  it('never rejects, also for a non-Error rejection', async () => {
    const f = fakeExec(res());
    f.exec.run = async () => { throw 'plain text'; };
    const row = await runCheckCommand({ exec: f.exec, env: ENV, maxOutputBytes: 10 }, spec());
    expect(row).toMatchObject({ status: 'error', exit_code: null, duration_ms: 0, output_tail: '[spawn failed: plain text]' });
  });
});
