import { describe, expect, it } from 'vitest';
import { QA_TEST_GLOBS } from '@orch/core/ports';
import type { ExitContract, RunId, TaskId } from '@orch/core/types';
import { createPolicyOps } from '../src/generate-policy';
import { PolicyError } from '../src/policy-error';

const RUN = 'r-4kx9m2' as RunId;
const TASK = 'r-4kx9m2.t3' as TaskId;
const ops = createPolicyOps({ home: '/Users/dev/.orch' });

function contract(over: Partial<ExitContract> = {}): ExitContract {
  return {
    scope: { allow: ['src/**'], deny: [] },
    protected: [],
    creates: [],
    allow_empty: false,
    checks: [{ id: 'c1', label: 'Check 1', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 60 }],
    ...over,
  };
}

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof PolicyError ? e.code : 'not a PolicyError';
  }
}

function deepFreeze<T>(x: T): T {
  if (typeof x === 'object' && x !== null) {
    Object.freeze(x);
    for (const v of Object.values(x)) deepFreeze(v);
  }
  return x;
}

describe('createPolicyOps().generatePolicy', () => {
  it('builder: settings path, both lists and settingsJson agree', () => {
    const p = ops.generatePolicy(contract(), 'strict', RUN, TASK, 'builder');
    expect(p.settingsPath).toBe('/Users/dev/.orch/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json');
    expect(p.settingsJson).toEqual({ permissions: { allow: p.allowedTools, deny: p.disallowedTools } });
    expect(p.allowedTools.slice(0, 2)).toEqual(['Read(./**)', 'Edit(src/**)']);
    expect(p.allowedTools[p.allowedTools.length - 1]).toBe('Bash(pnpm test)');
    expect(p.allowedTools).toContain('Bash(git merge orch/r-4kx9m2/run)');
  });

  it('settingsJson lists are separate arrays from the top-level lists', () => {
    const p = ops.generatePolicy(contract(), 'strict', RUN, TASK, 'builder');
    expect(p.settingsJson.permissions.allow).not.toBe(p.allowedTools);
    expect(p.settingsJson.permissions.deny).not.toBe(p.disallowedTools);
  });

  it('removes duplicates and keeps the first occurrence', () => {
    const c = contract({
      scope: { allow: ['src/**', 'src/**'], deny: [] },
      checks: [
        { id: 'c1', label: 'a', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 60 },
        { id: 'c2', label: 'b', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 60 },
      ],
    });
    const p = ops.generatePolicy(c, 'strict', RUN, TASK, 'builder');
    expect(p.allowedTools.filter((x) => x === 'Edit(src/**)')).toHaveLength(1);
    expect(p.allowedTools.filter((x) => x === 'Bash(pnpm test)')).toHaveLength(1);
    expect(new Set(p.disallowedTools).size).toBe(p.disallowedTools.length);
  });

  it('check commands are matched against the final deny list (a protected-file deny does not shadow a command)', () => {
    const c = contract({
      checks: [
        { id: 'c1', label: 'a', argv: ['curl', '-sf', 'localhost'], expect: { exit: 0 }, timeout_s: 60 },
        { id: 'c2', label: 'b', argv: ['node', 'x.mjs'], expect: { exit: 0 }, timeout_s: 60 },
      ],
    });
    const p = ops.generatePolicy(c, 'strict', RUN, TASK, 'builder');
    expect(p.allowedTools).not.toContain('Bash(curl -sf localhost)');
    expect(p.allowedTools).toContain('Bash(node x.mjs)');
  });

  it('qa: edits come from QA_TEST_GLOBS, no merge command, check commands still allowed', () => {
    const p = ops.generatePolicy(contract(), 'strict', RUN, TASK, 'qa');
    for (const g of QA_TEST_GLOBS) expect(p.allowedTools).toContain(`Edit(${g})`);
    expect(p.allowedTools).not.toContain('Bash(git merge orch/r-4kx9m2/run)');
    expect(p.allowedTools).not.toContain('Edit(src/**)');
    expect(p.allowedTools).toContain('Bash(pnpm test)');
  });

  it('planner: null contract and null task id give read-only rules and a plan.settings.json path', () => {
    const p = ops.generatePolicy(null, 'strict', RUN, null, 'planner');
    expect(p.allowedTools).toEqual(['Read(./**)']);
    expect(p.settingsPath).toBe('/Users/dev/.orch/runs/r-4kx9m2/policy/plan.settings.json');
    expect(p.disallowedTools).toContain('Bash(git push*)');
  });

  it('strips trailing slashes from home', () => {
    const p = createPolicyOps({ home: '/Users/dev/.orch///' }).generatePolicy(contract(), 'strict', RUN, TASK, 'builder');
    expect(p.settingsPath).toBe('/Users/dev/.orch/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json');
  });

  it('is deterministic and does not change a frozen contract', () => {
    const c = deepFreeze(contract({ protected: ['package.json'] }));
    const a = ops.generatePolicy(c, 'strict', RUN, TASK, 'builder');
    const b = ops.generatePolicy(c, 'strict', RUN, TASK, 'builder');
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('throws the right code for each bad input', () => {
    expect(codeOf(() => ops.generatePolicy(contract(), 'standard' as 'strict', RUN, TASK, 'builder'))).toBe('unknown_preset');
    expect(codeOf(() => ops.generatePolicy(contract(), 'strict', RUN, TASK, 'admin' as 'builder'))).toBe('invalid_role');
    expect(codeOf(() => ops.generatePolicy(contract(), 'strict', RUN, 'r-aaaaaa.t1' as TaskId, 'builder'))).toBe('invalid_id');
    expect(codeOf(() => ops.generatePolicy(contract(), 'strict', RUN, null, 'builder'))).toBe('invalid_id');
    expect(codeOf(() => ops.generatePolicy(null, 'strict', RUN, TASK, 'qa'))).toBe('invalid_id');
    expect(codeOf(() => ops.generatePolicy(contract(), 'strict', RUN, null, 'planner'))).toBe('invalid_id');
    expect(codeOf(() => ops.generatePolicy(null, 'strict', RUN, TASK, 'planner'))).toBe('invalid_id');
    expect(codeOf(() => ops.generatePolicy(contract({ scope: { allow: ['**'], deny: [] } }), 'strict', RUN, TASK, 'builder'))).toBe('reserved_glob');
    expect(codeOf(() => ops.generatePolicy(contract({ scope: { allow: ['../x/**'], deny: [] } }), 'strict', RUN, TASK, 'builder'))).toBe('unsafe_glob');
  });

  it('createPolicyOps with different homes gives different settings paths, same lists', () => {
    const a = createPolicyOps({ home: '/a' }).generatePolicy(contract(), 'strict', RUN, TASK, 'builder');
    const b = createPolicyOps({ home: '/b' }).generatePolicy(contract(), 'strict', RUN, TASK, 'builder');
    expect(a.settingsPath).toBe('/a/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json');
    expect(b.settingsPath).toBe('/b/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json');
    expect(a.allowedTools).toEqual(b.allowedTools);
  });
});
