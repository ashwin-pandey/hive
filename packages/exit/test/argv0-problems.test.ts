import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { argv0Problems } from '../src/argv0-problems';

const withArgvs = (...argvs: string[][]): ExitContract => ({
  scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false,
  checks: argvs.map((argv, i) => ({ id: i === 0 ? 'unit' : `c${i}`, label: 'l', argv, expect: { exit: 0 }, timeout_s: 60 })),
});

describe('argv0Problems (rules S1 and S2)', () => {
  it('34: a shell is refused (S2)', () => {
    expect(argv0Problems(withArgvs(['bash', '-c', 'pnpm test']))).toEqual(['S2 check unit: argv[0] "bash" is a shell or wrapper']);
  });
  it('S1: a shell string in argv[0] is refused', () => {
    expect(argv0Problems(withArgvs(['pnpm test']))).toEqual(['S1 check unit: argv[0] "pnpm test" must match ^[A-Za-z0-9_.@+/-]+$']);
  });
  it('accepts normal commands', () => {
    expect(argv0Problems(withArgvs(['pnpm', 'test'], ['node', 'a.mjs'], ['./scripts/run.sh'], ['@scope/tool'], ['python3.12', 'x.py']))).toEqual([]);
  });
  it('S2 uses the basename, so a path to a shell is refused and the text keeps argv[0]', () => {
    expect(argv0Problems(withArgvs(['/bin/bash', '-c', 'x']))).toEqual(['S2 check unit: argv[0] "/bin/bash" is a shell or wrapper']);
  });
  it('refuses every listed wrapper', () => {
    const names = 'sh bash zsh dash ksh fish csh tcsh cmd powershell pwsh env sudo doas su xargs nohup timeout nice eval exec command time watch'.split(' ');
    for (const n of names) expect(argv0Problems(withArgvs([n, 'x'])), n).toHaveLength(1);
  });
  it('is case sensitive for the wrapper names', () => {
    expect(argv0Problems(withArgvs(['Bash']))).toEqual([]);
  });
  it('reports per check in check order, S1 before S2', () => {
    expect(argv0Problems(withArgvs(['env', 'A=1', 'x'], ['a b'], ['sudo']))).toEqual([
      'S2 check unit: argv[0] "env" is a shell or wrapper',
      'S1 check c1: argv[0] "a b" must match ^[A-Za-z0-9_.@+/-]+$',
      'S2 check c2: argv[0] "sudo" is a shell or wrapper',
    ]);
  });
  it('S2 matches the exact basename only, so a near miss gives just S1', () => {
    expect(argv0Problems(withArgvs(['sudo!']))).toEqual(['S1 check unit: argv[0] "sudo!" must match ^[A-Za-z0-9_.@+/-]+$']);
  });
});
