import { describe, expect, it } from 'vitest';
import { checkCustomRule, permissionSettingsProblem } from '../src/check-custom-rule';
import { buildAllowList } from '../src/build-allow-list';

describe('checkCustomRule', () => {
  it.each(['Bash(npm run e2e*)', 'Bash(make lint)', 'Bash(gradle test*)', 'Bash(node scripts/check.js)'])('accepts %s', (r) => expect(checkCustomRule(r)).toBeNull());
  it.each([
    ['npm run e2e', 'Bash('],
    ['Bash(npm test; rm -rf x)', 'may not contain'],
    ['Bash(npm test | tee x)', 'may not contain'],
    ['Bash($(whoami))', 'may not contain'],
    ['Bash(bash -c x)', 'cannot be allowed'],
    ['Bash(env*)', 'cannot be allowed'],
    ['Bash(git push*)', 'overlaps'],
    ['Bash(git*)', 'overlaps'],
    ['Bash(gh pr create)', 'cannot be allowed'],
    ['Bash(curl http://x)', 'overlaps'],
    ['Bash(*)', 'Use only'],
    ['Bash(npm * test)', 'last character'],
    ['Edit(src/**)', 'Bash('],
  ])('rejects %s', (r, why) => expect(checkCustomRule(r)).toContain(why));
});

describe('permissionSettingsProblem', () => {
  it('flags an unknown group and a bad custom rule', () => {
    expect(permissionSettingsProblem({ disabled_groups: ['nope'], custom: [] }, ['make'])).toEqual({ field: 'disabled_groups', message: 'Unknown group: nope.' });
    expect(permissionSettingsProblem({ disabled_groups: [], custom: ['Bash(sudo x)'] }, ['make'])?.field).toBe('custom');
    expect(permissionSettingsProblem({ disabled_groups: ['make'], custom: ['Bash(npm run e2e*)'] }, ['make'])).toBeNull();
  });
});

describe('buildAllowList with permission settings', () => {
  const contract = { scope: { allow: ['src/**'], deny: [] }, checks: [] } as never;
  it('drops a switched-off group and adds custom rules in standard only', () => {
    const on = buildAllowList(contract, 'builder', 'r-abc123', 'standard');
    expect(on).toContain('Bash(make test*)');
    const settings = { disabled_groups: ['make'], custom: ['Bash(npm run e2e*)'] };
    const off = buildAllowList(contract, 'builder', 'r-abc123', 'standard', settings);
    expect(off).not.toContain('Bash(make test*)');
    expect(off).toContain('Bash(npm test*)');
    expect(off).toContain('Bash(npm run e2e*)');
    const strict = buildAllowList(contract, 'builder', 'r-abc123', 'strict', settings);
    expect(strict).not.toContain('Bash(npm run e2e*)');
  });
  it('never gives the planner the extras', () => {
    expect(buildAllowList(null, 'planner', 'r-abc123', 'standard', { disabled_groups: [], custom: ['Bash(npm run e2e*)'] })).not.toContain('Bash(npm run e2e*)');
  });
});

describe('standard inspect group', () => {
  const contract = { scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks: [] } as never;
  it('allows read commands for builder and qa, and denies redirection writes only under standard with run-scripts off', async () => {
    const { createPolicyOps } = await import('../src/generate-policy');
    const ops = createPolicyOps({ home: '/h' });
    const std = ops.generatePolicy({ ...(contract as object), checks: [] } as never, 'standard', 'r-abc123', 'r-abc123.t1', 'builder');
    expect(std.allowedTools).toEqual(expect.arrayContaining(['Bash(git status*)', 'Bash(grep *)', 'Bash(cat *)', 'Bash(echo *)']));
    expect(std.allowedTools).toContain('Bash(mkdir *)');
    expect(std.disallowedTools).not.toContain('Bash(* > *)');
    const tight = createPolicyOps({ home: '/h', permissions: () => ({ disabled_groups: ['run_scripts'], custom: [] }) }).generatePolicy({ ...(contract as object), checks: [] } as never, 'standard', 'r-abc123', 'r-abc123.t1', 'builder');
    expect(tight.disallowedTools).toEqual(expect.arrayContaining(['Bash(* > *)', 'Bash(tee *)']));
    const strict = ops.generatePolicy({ ...(contract as object), checks: [] } as never, 'strict', 'r-abc123', 'r-abc123.t1', 'builder');
    expect(strict.allowedTools).not.toContain('Bash(cat *)');
    expect(strict.disallowedTools).not.toContain('Bash(* > *)');
  });
});
