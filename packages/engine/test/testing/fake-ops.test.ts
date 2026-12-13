import { describe, it, expect } from 'vitest';
import { createFakeExit } from '../../src/testing/fake-exit';
import { createFakePolicy } from '../../src/testing/fake-policy';
import { createFakeMemory } from '../../src/testing/fake-memory';
import type { ExitContract, QaVerdict } from '@orch/core';

const contract = { scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks: [{ id: 'test', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }] } as ExitContract;

describe('createFakeExit', () => {
  it('returns passing rows with the spec check ids', async () => {
    const e = createFakeExit();
    expect(e.scopeCheck(contract, []).check_id).toBe('scope');
    expect(e.protectedCheck(contract, []).kind).toBe('protected');
    expect(e.emptyDiffCheck(contract, []).status).toBe('pass');
    expect(await e.runContract('r-000001.t1', contract)).toEqual([{ kind: 'contract', check_id: 'test', label: 'Unit tests', status: 'pass', exit_code: 0, duration_ms: 10, output_tail: '' }]);
    expect(await e.runFinalCheck('/w', ['pnpm', 'test'], 1800)).toEqual({ kind: 'final', check_id: 'final', label: 'Full test suite', status: 'pass', exit_code: 0, duration_ms: 50, output_tail: '' });
    expect(e.qaScopeCheck([]).check_id).toBe('qa_scope');
    expect(e.calls.map((c) => c.method)).toEqual(['scopeCheck', 'protectedCheck', 'emptyDiffCheck', 'runContract', 'runFinalCheck', 'qaScopeCheck']);
  });
  it('classifyQa passes a clean pass verdict, fails a fail verdict, a high finding and equal profiles', () => {
    const e = createFakeExit();
    const ok: QaVerdict = { verdict: 'pass', summary: 's', findings: [], tests_added: [] };
    expect(e.classifyQa(ok, 'pf_000001', 'pf_000002')).toEqual({ outcome: 'pass', reasons: [] });
    expect(e.classifyQa({ ...ok, verdict: 'fail' }, 'pf_000001', 'pf_000002').outcome).toBe('fail');
    expect(e.classifyQa({ ...ok, findings: [{ severity: 'high', file: null, line: null, reason: 'r' }] }, 'pf_000001', 'pf_000002').outcome).toBe('fail');
    expect(e.classifyQa(ok, 'pf_000001', 'pf_000001').outcome).toBe('fail');
  });
  it('overrides win over the defaults', () => {
    const e = createFakeExit();
    e.overrides.scopeCheck = () => ({ kind: 'scope', check_id: 'scope', label: 'Scope', status: 'fail', exit_code: null, duration_ms: 0, output_tail: 'bad' });
    expect(e.scopeCheck(contract, ['x']).status).toBe('fail');
  });
});

describe('createFakePolicy', () => {
  it('builds a deterministic policy and records calls', () => {
    const p = createFakePolicy();
    const a = p.generatePolicy(contract, 'strict', 'r-000001', 'r-000001.t1', 'builder');
    expect(a.settingsPath).toBe('/home/orch/runs/r-000001/policy/r-000001.t1.settings.json');
    expect(p.generatePolicy(null, 'strict', 'r-000001', null, 'planner').settingsPath).toBe('/home/orch/runs/r-000001/policy/plan.settings.json');
    expect(a.allowedTools).toEqual(['Read']);
    expect(p.calls.length).toBe(2);
  });
});

describe('createFakeMemory', () => {
  it('appends notes once per (session, text), slices and lists them', async () => {
    const m = createFakeMemory();
    expect(await m.readSlice('r-000001')).toBe('(none)');
    expect(await m.appendNotes('r-000001', 's_00000001', ['use pnpm', 'use pnpm', 'second'], 'r-000001.t1')).toBe(2);
    expect(await m.appendNotes('r-000001', 's_00000001', ['use pnpm'])).toBe(0);
    expect(await m.readSlice('r-000001')).toBe('- [s_00000001] use pnpm\n- [s_00000001] second');
    const notes = await m.listNotes('r-000001');
    expect(notes.map((n) => n.seq)).toEqual([1, 2]);
    expect(notes[0]).toMatchObject({ session_id: 's_00000001', task_id: 'r-000001.t1', text: 'use pnpm' });
    expect(m.sanitizeNote('  hi  ')).toBe('hi');
    expect(m.sanitizeNote('   ')).toBeNull();
  });
});
