import { describe, expect, it } from 'vitest';
import { checkGlob } from '../src/check-glob';
import { PolicyError } from '../src/policy-error';

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof PolicyError ? e.code : 'not a PolicyError';
  }
}

describe('checkGlob', () => {
  it.each(['src/**', 'a.b', '**/*.ts', '.github/**', '.env', 'docs/*.{md,txt}', 'a..b/c', 'src/(a)/x', 'x'.repeat(200)])(
    'accepts %s',
    (g) => {
      expect(codeOf(() => checkGlob(g))).toBeNull();
    },
  );

  it.each([
    ['empty', ''],
    ['201 characters', 'x'.repeat(201)],
    ['leading slash', '/abs/path'],
    ['leading bang', '!src/**'],
    ['leading tilde', '~/x'],
    ['leading dot slash', './src/**'],
    ['backslash', 'a\\b'],
    ['NUL character', 'a\u0000b'],
    ['newline', 'a\nb'],
    ['tab', 'a\tb'],
    ['leading .. segment', '../outside/**'],
    ['middle .. segment', 'a/../b'],
    ['trailing .. segment', 'a/..'],
    ['bang before paren at the start', '!(a)'],
  ])('throws unsafe_glob for %s', (_name, g) => {
    expect(codeOf(() => checkGlob(g))).toBe('unsafe_glob');
  });

  it.each(['src/@(a|b)/x', 'src/+(a)', 'src/?(a)', 'src/*(a)', 'src/!(a)', '*(a)', '@(a)'])('throws unsupported_glob for extglob %s', (g) => {
    expect(codeOf(() => checkGlob(g))).toBe('unsupported_glob');
  });

  it('puts the glob in the error detail', () => {
    try {
      checkGlob('../x');
      expect('no throw').toBe('throw');
    } catch (e) {
      expect((e as PolicyError).detail).toBe('../x');
    }
  });
});
