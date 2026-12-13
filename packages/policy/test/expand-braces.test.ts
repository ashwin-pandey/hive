import { describe, expect, it } from 'vitest';
import { expandBraces } from '../src/expand-braces';
import { PolicyError } from '../src/policy-error';

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof PolicyError ? e.code : 'not a PolicyError';
  }
}

describe('expandBraces', () => {
  it('returns a glob without braces unchanged, as a one-element array', () => {
    expect(expandBraces('src/**')).toEqual(['src/**']);
    expect(expandBraces('*.md')).toEqual(['*.md']);
  });

  it('expands one group left to right', () => {
    expect(expandBraces('docs/*.{md,txt}')).toEqual(['docs/*.md', 'docs/*.txt']);
    expect(expandBraces('{src,lib}/**/*.ts')).toEqual(['src/**/*.ts', 'lib/**/*.ts']);
  });

  it('expands several groups with the first group changing slowest', () => {
    expect(expandBraces('{a,b}/{c,d}.{x,y}')).toEqual([
      'a/c.x', 'a/c.y', 'a/d.x', 'a/d.y', 'b/c.x', 'b/c.y', 'b/d.x', 'b/d.y',
    ]);
  });

  it('allows exactly 32 results and 3 groups', () => {
    expect(expandBraces('{a,b,c,d}{e,f,g,h}{i,j}')).toHaveLength(32);
    expect(expandBraces('x{a,b}{c,d}{e,f}')).toHaveLength(8);
  });

  it('does not treat a dollar sign in an alternative specially', () => {
    expect(expandBraces('{a$&,b}/x')).toEqual(['a$&/x', 'b/x']);
  });

  it('throws unsupported_glob for a group with one alternative', () => {
    expect(codeOf(() => expandBraces('{a}'))).toBe('unsupported_glob');
  });

  it('throws unsupported_glob for an empty alternative', () => {
    expect(codeOf(() => expandBraces('src/{a,}'))).toBe('unsupported_glob');
    expect(codeOf(() => expandBraces('src/{,a}'))).toBe('unsupported_glob');
  });

  it('throws unsupported_glob for an alternative containing ..', () => {
    expect(codeOf(() => expandBraces('{a,..}/x'))).toBe('unsupported_glob');
    expect(codeOf(() => expandBraces('{a,../b}/x'))).toBe('unsupported_glob');
  });

  it('throws unsupported_glob for nested or unbalanced braces', () => {
    expect(codeOf(() => expandBraces('{a,{b,c}}'))).toBe('unsupported_glob');
    expect(codeOf(() => expandBraces('{a,b'))).toBe('unsupported_glob');
    expect(codeOf(() => expandBraces('a}b'))).toBe('unsupported_glob');
  });

  it('throws unsupported_glob for 4 groups and for more than 32 results', () => {
    expect(codeOf(() => expandBraces('{a,b}{c,d}{e,f}{g,h}'))).toBe('unsupported_glob');
    expect(codeOf(() => expandBraces('{a,b,c}{d,e,f}{g,h,i,j}'))).toBe('unsupported_glob');
  });

  it('puts the original glob in the error detail', () => {
    try {
      expandBraces('{a}');
      expect('no throw').toBe('throw');
    } catch (e) {
      expect((e as PolicyError).detail).toBe('{a}');
    }
  });
});
