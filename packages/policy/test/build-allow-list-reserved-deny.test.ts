import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { buildAllowList } from '../src/build-allow-list';
import { buildDenyList } from '../src/build-deny-list';
import { PolicyError } from '../src/policy-error';

const RUN = 'r-4kx9m2';

function contract(allow: string[], deny: string[]): ExitContract {
  return { scope: { allow, deny }, protected: [], creates: [], allow_empty: false, checks: [] };
}

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof PolicyError ? e.code : 'other';
  }
}

describe('buildAllowList reserved paths carve-out', () => {
  it('allow ** with deny covering every reserved path does not throw and the deny list blocks them', () => {
    const c = contract(['**'], ['.git/**', '.orch/**', '.claude/**']);
    expect(buildAllowList(c, 'builder', RUN)).toContain('Edit(**)');
    const deny = buildDenyList(c, 'builder');
    for (const d of ['Edit(.git/**)', 'Edit(.orch/**)', 'Edit(.claude/**)']) expect(deny).toContain(d);
  });

  it('allow ** with empty deny still throws reserved_glob', () => {
    expect(codeOf(() => buildAllowList(contract(['**'], []), 'builder', RUN))).toBe('reserved_glob');
  });

  it('allow ** with deny covering only some reserved paths still throws reserved_glob', () => {
    expect(codeOf(() => buildAllowList(contract(['**'], ['.git/**', '.orch/**']), 'builder', RUN))).toBe('reserved_glob');
  });
});
