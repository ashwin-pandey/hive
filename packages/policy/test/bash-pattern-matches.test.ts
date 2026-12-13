import { describe, expect, it } from 'vitest';
import { bashPatternMatches } from '../src/bash-pattern-matches';

describe('bashPatternMatches', () => {
  it('a pattern without a trailing * matches only the identical command', () => {
    expect(bashPatternMatches('Bash(git status)', 'git status')).toBe(true);
    expect(bashPatternMatches('Bash(git status)', 'git status -s')).toBe(false);
    expect(bashPatternMatches('Bash(git status)', 'git statu')).toBe(false);
  });

  it('a prefix pattern without a space before * matches any command starting with the prefix', () => {
    expect(bashPatternMatches('Bash(git push*)', 'git push origin main')).toBe(true);
    expect(bashPatternMatches('Bash(git push*)', 'git push')).toBe(true);
    expect(bashPatternMatches('Bash(git push*)', 'git pushx')).toBe(true);
    expect(bashPatternMatches('Bash(git push*)', 'git pull')).toBe(false);
    expect(bashPatternMatches('Bash(gh*)', 'ghost')).toBe(true);
  });

  it('a prefix pattern with a space before * also matches the bare command', () => {
    expect(bashPatternMatches('Bash(nc *)', 'nc')).toBe(true);
    expect(bashPatternMatches('Bash(nc *)', 'nc host 80')).toBe(true);
    expect(bashPatternMatches('Bash(nc *)', 'ncat')).toBe(false);
    expect(bashPatternMatches('Bash(rm *)', 'rm')).toBe(true);
    expect(bashPatternMatches('Bash(rm *)', 'rmdir x')).toBe(false);
  });

  it('git -* matches git with a leading option and nothing else', () => {
    expect(bashPatternMatches('Bash(git -*)', 'git -C x status')).toBe(true);
    expect(bashPatternMatches('Bash(git -*)', 'git status')).toBe(false);
    expect(bashPatternMatches('Bash(git -*)', 'git')).toBe(false);
  });

  it('a bare * pattern matches every command', () => {
    expect(bashPatternMatches('Bash(*)', 'anything at all')).toBe(true);
  });
});
