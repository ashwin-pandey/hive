import { describe, expect, it } from 'vitest';
import type { Exec, ExecResult } from '@orch/core/ports';
import type { ExitContract, QaVerdict } from '@orch/core/types';
import { createExitOps } from '../src/create-exit-ops';

const ok: ExecResult = { exitCode: 0, signal: null, stdout: 'fine\n', stderr: '', timedOut: false, truncated: false, durationMs: 4 };
const exec: Exec = { async run() { return ok; } };
const ops = createExitOps({ exec, worktreePath: (t) => `/w/${t}`, processEnv: { PATH: '/x' }, execDir: '/e', extraPath: [] });
const C1: ExitContract = {
  scope: { allow: ['src/**'], deny: [] }, protected: ['package.json'], creates: [], allow_empty: false,
  checks: [{ id: 'unit', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 60 }],
};

describe('createExitOps', () => {
  it('exposes the seven operations', () => {
    expect(Object.keys(ops).sort()).toEqual(['classifyQa', 'emptyDiffCheck', 'protectedCheck', 'qaScopeCheck', 'runContract', 'runFinalCheck', 'scopeCheck']);
  });

  it('scopeCheck, protectedCheck and emptyDiffCheck are the pure checks', () => {
    expect(ops.scopeCheck(C1, ['src/a.ts'])).toMatchObject({ kind: 'scope', status: 'pass', output_tail: 'all 1 changed file(s) are in scope' });
    expect(ops.scopeCheck(C1, ['README.md'])).toMatchObject({ status: 'fail', output_tail: 'out of scope: 1 file(s)\nREADME.md' });
    expect(ops.protectedCheck(C1, ['package.json'])).toMatchObject({ kind: 'protected', status: 'fail' });
    expect(ops.emptyDiffCheck(C1, [])).toMatchObject({ kind: 'empty_diff', status: 'fail', output_tail: 'no files changed (allow_empty is false)' });
  });

  it('qaScopeCheck and classifyQa follow the spec', () => {
    expect(ops.qaScopeCheck([{ status: 'M', path: 'src/a.ts' }])).toMatchObject({ check_id: 'qa_scope', status: 'fail' });
    const v: QaVerdict = { verdict: 'pass', summary: 'ok', findings: [{ severity: 'high', file: 'src/a.ts', line: 7, reason: 'SQL built from input' }], tests_added: [] };
    expect(ops.classifyQa(v, 'pf_aaaaaa', 'pf_bbbbbb')).toEqual({ outcome: 'fail', reasons: ['high_finding: src/a.ts:7 SQL built from input'] });
  });

  it('runContract runs the checks through the injected exec', async () => {
    expect(await ops.runContract('r-aaaaaa.t1', C1)).toEqual([
      { kind: 'contract', check_id: 'unit', label: 'Unit tests', status: 'pass', exit_code: 0, duration_ms: 4, output_tail: 'fine' },
    ]);
  });

  it('runFinalCheck returns the final row', async () => {
    expect(await ops.runFinalCheck('/w/merge', ['pnpm', 'test'], 100)).toEqual({
      kind: 'final', check_id: 'final', label: 'Full test suite', status: 'pass', exit_code: 0, duration_ms: 4, output_tail: 'fine',
    });
  });

  it('the methods work when called without the ops object (destructured)', async () => {
    const { scopeCheck, runContract } = ops;
    expect(scopeCheck(C1, []).output_tail).toBe('no changed files');
    expect(await runContract('r-aaaaaa.t1', C1)).toHaveLength(1);
  });
});
