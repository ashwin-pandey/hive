import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { buildDenyList } from '../src/build-deny-list';
import { PolicyError } from '../src/policy-error';
import { STRICT_PRESET } from '../src/strict-preset';

const STATIC_PATHS = STRICT_PRESET.static_deny_paths;
const STATIC_BASH = STRICT_PRESET.static_deny_bash;

function contract(over: Partial<ExitContract> & { deny?: string[] }): ExitContract {
  return {
    scope: { allow: ['src/**'], deny: over.deny ?? [] },
    protected: over.protected ?? [],
    creates: over.creates ?? [],
    allow_empty: false,
    checks: [],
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

describe('buildDenyList', () => {
  it('planner: static path denies then static bash denies, nothing else', () => {
    expect(buildDenyList(null, 'planner')).toEqual([...STATIC_PATHS, ...STATIC_BASH]);
  });

  it('builder: static paths, scope.deny edits, protected edits, static bash, in that order', () => {
    const got = buildDenyList(contract({ deny: ['src/generated/**'], protected: ['package.json', '.github/**'] }), 'builder');
    expect(got).toEqual([
      ...STATIC_PATHS,
      'Edit(src/generated/**)',
      'Edit(package.json)',
      'Edit(.github/**)',
      ...STATIC_BASH,
    ]);
  });

  it('builder: brace globs in scope.deny and protected are expanded', () => {
    const got = buildDenyList(contract({ deny: ['gen/{a,b}/**'], protected: ['{x,y}.lock'] }), 'builder');
    expect(got.slice(STATIC_PATHS.length, STATIC_PATHS.length + 4)).toEqual([
      'Edit(gen/a/**)', 'Edit(gen/b/**)', 'Edit(x.lock)', 'Edit(y.lock)',
    ]);
  });

  it('qa: protected edits are denied, scope.deny is not used', () => {
    const got = buildDenyList(contract({ deny: ['src/generated/**'], protected: ['vitest.config.ts'] }), 'qa');
    expect(got).toEqual([...STATIC_PATHS, 'Edit(vitest.config.ts)', ...STATIC_BASH]);
  });

  it('rule P3: a protected expansion matching a literal creates path is not denied', () => {
    const got = buildDenyList(contract({ protected: ['test/**', 'package.json'], creates: ['test/new.test.ts'] }), 'builder');
    expect(got).toEqual([...STATIC_PATHS, 'Edit(package.json)', ...STATIC_BASH]);
  });

  it('rule P3 applies per expansion and to qa too', () => {
    const got = buildDenyList(contract({ protected: ['{a,b}/**'], creates: ['a/new.ts'] }), 'qa');
    expect(got).toEqual([...STATIC_PATHS, 'Edit(b/**)', ...STATIC_BASH]);
  });

  it('keeps duplicates (the caller removes them)', () => {
    const got = buildDenyList(contract({ protected: ['a.json', 'a.json'] }), 'builder');
    expect(got.filter((x) => x === 'Edit(a.json)')).toHaveLength(2);
  });

  it('throws unsafe_glob for a bad scope.deny glob (builder) and a bad protected glob (builder and qa)', () => {
    expect(codeOf(() => buildDenyList(contract({ deny: ['../x'] }), 'builder'))).toBe('unsafe_glob');
    expect(codeOf(() => buildDenyList(contract({ protected: ['/etc/**'] }), 'builder'))).toBe('unsafe_glob');
    expect(codeOf(() => buildDenyList(contract({ protected: ['!x'] }), 'qa'))).toBe('unsafe_glob');
  });

  it('qa ignores a bad scope.deny glob; planner ignores everything in the contract', () => {
    expect(codeOf(() => buildDenyList(contract({ deny: ['../x'] }), 'qa'))).toBeNull();
    expect(buildDenyList(contract({ protected: ['../x'] }), 'planner')).toEqual([...STATIC_PATHS, ...STATIC_BASH]);
  });

  it('throws invalid_id for builder or qa with a null contract', () => {
    expect(codeOf(() => buildDenyList(null, 'builder'))).toBe('invalid_id');
    expect(codeOf(() => buildDenyList(null, 'qa'))).toBe('invalid_id');
  });
});
