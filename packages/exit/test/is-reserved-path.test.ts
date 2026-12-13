import { describe, expect, it } from 'vitest';
import { isReservedPath } from '../src/is-reserved-path';

describe('isReservedPath', () => {
  it('flags .git and everything under it', () => {
    expect(isReservedPath('.git')).toBe(true);
    expect(isReservedPath('.git/config')).toBe(true);
    expect(isReservedPath('.git/hooks/pre-commit')).toBe(true);
  });

  it('flags everything under .orch/', () => {
    expect(isReservedPath('.orch/out/result.json')).toBe(true);
    expect(isReservedPath('.orch/probe')).toBe(true);
  });

  it('does not flag look-alike names or .claude', () => {
    expect(isReservedPath('.gitignore')).toBe(false);
    expect(isReservedPath('.github/workflows/ci.yml')).toBe(false);
    expect(isReservedPath('.orchestra/a')).toBe(false);
    expect(isReservedPath('.claude/settings.json')).toBe(false);
    expect(isReservedPath('src/.git/x')).toBe(false);
    expect(isReservedPath('src/a.ts')).toBe(false);
  });
});
