import { describe, expect, it } from 'vitest';
import { validateRepo } from '../../src/validate/validate-repo';
import { validateSha } from '../../src/validate/validate-sha';
import { validateBaseName } from '../../src/validate/validate-base-name';
import { GitError } from '../../src/git-error';

function kindOf(fn: () => void): string | null {
  try { fn(); return null; } catch (e) { return e instanceof GitError ? e.kind : 'not-a-git-error'; }
}

describe('validateRepo', () => {
  it('accepts owner/name forms', () => {
    for (const r of ['o/n', 'solarsquare/web-app', 'A_b.c/d-e.f', 'a/.github']) expect(kindOf(() => validateRepo(r))).toBeNull();
  });
  it('rejects bad repos with invalid_input', () => {
    for (const r of ['', 'noslash', 'a/b/c', 'a/b c', '../x', 'a/..', './x', 'a/.', '/b', 'a/']) expect(kindOf(() => validateRepo(r))).toBe('invalid_input');
  });
  it('rejects a non-string', () => {
    expect(kindOf(() => validateRepo(undefined as unknown as string))).toBe('invalid_input');
  });
});

describe('validateSha', () => {
  it('accepts 40 lower-case hex characters', () => {
    expect(kindOf(() => validateSha('a'.repeat(40)))).toBeNull();
    expect(kindOf(() => validateSha('0123456789abcdef0123456789abcdef01234567'))).toBeNull();
  });
  it('rejects short, long, upper-case and non-hex values', () => {
    for (const s of ['', 'a'.repeat(39), 'a'.repeat(41), 'A'.repeat(40), 'g'.repeat(40), 'main']) expect(kindOf(() => validateSha(s))).toBe('invalid_input');
  });
});

describe('validateBaseName', () => {
  it('accepts normal branch names', () => {
    for (const b of ['main', 'release/1.2', 'feat_x-y', 'a.b']) expect(kindOf(() => validateBaseName(b))).toBeNull();
  });
  it('rejects spaces, a leading dash or slash, empty and odd characters', () => {
    for (const b of ['', 'a b', '-x', '/x', 'a;b', 'a$b', 'a\nb', 'x~1']) expect(kindOf(() => validateBaseName(b))).toBe('invalid_input');
  });
});
