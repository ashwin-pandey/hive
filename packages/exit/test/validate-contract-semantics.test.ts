import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { validateContractSemantics } from '../src/validate-contract-semantics';

const ctx = (base: string[] = [], earlier: string[] = []) => ({ baseFiles: new Set(base), earlierCreates: new Set(earlier) });
const make = (over: Partial<ExitContract> = {}): ExitContract => ({
  scope: { allow: ['src/**', 'test/**'], deny: [] }, protected: [], creates: ['test/new.test.ts'], allow_empty: false,
  checks: [{ id: 'unit', label: 'Unit', argv: ['pnpm', 'exec', 'vitest', 'run', 'test/new.test.ts'], expect: { exit: 0 }, timeout_s: 60 }],
  ...over,
});

describe('validateContractSemantics', () => {
  it('returns [] for a sound contract', () => {
    expect(validateContractSemantics(make(), ctx())).toEqual([]);
  });
  it('34: reports the shell wrapper', () => {
    const c = make({ checks: [{ id: 'unit', label: 'U', argv: ['bash', '-c', 'pnpm test'], expect: { exit: 0 }, timeout_s: 60 }] });
    expect(validateContractSemantics(c, ctx())).toEqual(['S2 check unit: argv[0] "bash" is a shell or wrapper']);
  });
  it('35: reports a test file that does not exist', () => {
    const c = make({ creates: [], checks: [{ id: 'unit', label: 'U', argv: ['pnpm', 'exec', 'vitest', 'run', 'test/missing.test.ts'], expect: { exit: 0 }, timeout_s: 60 }] });
    expect(validateContractSemantics(c, ctx(['test/other.test.ts']))).toEqual(['S7 check unit: test/missing.test.ts is not on the base branch and not created by an earlier task']);
  });
  it('returns the problems in rule order: S1/S2, S3/S4, S5/S6, S7', () => {
    const c: ExitContract = {
      scope: { allow: ['**'], deny: [] }, protected: [], creates: [], allow_empty: false,
      checks: [
        { id: 'a', label: 'l', argv: ['env', 'x/y.ts'], expect: { stdout_regex: '(' }, timeout_s: 5 },
        { id: 'a', label: 'l', argv: ['node'], expect: { exit: 0 }, timeout_s: 5 },
      ],
    };
    const out = validateContractSemantics(c, ctx());
    expect(out.map((p) => p.slice(0, 2))).toEqual(['S2', 'S3', 'S5', 'S6', 'S7']);
    expect(out[0]).toBe('S2 check a: argv[0] "env" is a shell or wrapper');
    expect(out[4]).toBe('S7 check a: x/y.ts is not on the base branch and not created by an earlier task');
  });
  it('uses earlierCreates from the context', () => {
    const c = make({ creates: [], checks: [{ id: 'unit', label: 'U', argv: ['node', 'src/gen.js'], expect: { exit: 0 }, timeout_s: 5 }] });
    expect(validateContractSemantics(c, ctx([], ['src/gen.js']))).toEqual([]);
  });
});
