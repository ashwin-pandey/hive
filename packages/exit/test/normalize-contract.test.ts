import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ContractError } from '../src/contract-error';
import { normalizeContract } from '../src/normalize-contract';

const dir = fileURLToPath(new URL('../../contract/schemas/examples/', import.meta.url));
const load = (name: string): unknown => JSON.parse(readFileSync(dir + name, 'utf8'));
const names = (prefix: string) => readdirSync(dir).filter((f) => f.startsWith(prefix)).sort();
const errorsOf = (raw: unknown): string[] => {
  try { normalizeContract(raw); } catch (e) { if (e instanceof ContractError) return e.errors; throw e; }
  return [];
};

describe('normalizeContract: defaults', () => {
  it('fills every default for the minimal example', () => {
    expect(normalizeContract(load('contract-valid-minimal.json'))).toEqual({
      scope: { allow: ['src/greet.ts'], deny: [] },
      protected: [],
      creates: [],
      allow_empty: false,
      checks: [{ id: 'unit', label: 'Unit tests', argv: ['pnpm', 'exec', 'vitest', 'run', 'test/greet.test.ts'], expect: { exit: 0 }, timeout_s: 300 }],
    });
  });

  it('keeps given values and expectation keys exactly', () => {
    const c = normalizeContract(load('contract-valid-stdout.json'));
    expect(c.allow_empty).toBe(true);
    expect(c.checks[0]).toEqual({ id: 'count', label: 'Prints a count', argv: ['node', 'scripts/count.mjs'], expect: { stdout_regex: '^total: [0-9]+$' }, timeout_s: 300 });
    expect(c.checks[1]).toEqual({ id: 'ver', label: 'Version line', argv: ['node', '--version'], expect: { exit: 0, stdout_contains: 'v' }, timeout_s: 1 });
    expect('exit' in c.checks[0]!.expect).toBe(false);
  });

  it('keeps the full example unchanged', () => {
    const raw = load('contract-valid-full.json');
    expect(normalizeContract(raw)).toEqual(raw);
  });

  it('does not change its input', () => {
    const raw = load('contract-valid-minimal.json');
    const copy = JSON.parse(JSON.stringify(raw));
    normalizeContract(raw);
    expect(raw).toEqual(copy);
  });
});

describe('normalizeContract: examples from the schema folder', () => {
  for (const f of names('contract-valid-')) {
    it(`accepts ${f}`, () => {
      expect(errorsOf(load(f))).toEqual([]);
    });
  }
  for (const f of names('contract-invalid-')) {
    it(`rejects ${f} with a ContractError`, () => {
      expect(() => normalizeContract(load(f))).toThrow(ContractError);
      expect(errorsOf(load(f)).length).toBeGreaterThan(0);
    });
  }
});

describe('normalizeContract: error paths', () => {
  const base = () => ({ scope: { allow: ['src/**'] }, checks: [{ id: 'unit', label: 'Unit', argv: ['pnpm', 'test'], expect: { exit: 0 } }] });

  it('reports the path of the shell string argv', () => {
    expect(errorsOf(load('contract-invalid-shell-string.json')).some((e) => e.startsWith('$.checks[0].argv'))).toBe(true);
  });
  it('reports the path of an empty checks list', () => {
    expect(errorsOf(load('contract-invalid-no-checks.json')).some((e) => e.startsWith('$.checks'))).toBe(true);
  });
  it('reports the path of a bad timeout and a bad id', () => {
    expect(errorsOf(load('contract-invalid-timeout.json')).some((e) => e.startsWith('$.checks[0].timeout_s'))).toBe(true);
    expect(errorsOf(load('contract-invalid-check-id.json')).some((e) => e.startsWith('$.checks[0].id'))).toBe(true);
  });
  it('rejects non-objects', () => {
    for (const raw of [null, 'x', 5, [], undefined]) expect(() => normalizeContract(raw)).toThrow(ContractError);
  });
  it('rejects a glob that starts with ! or ./ or contains a backslash or a control character', () => {
    for (const g of ['!src/**', './src/**', 'src\\a', 'src/\u0001a', '/abs', 'a/../b', '..', '']) {
      const raw = base();
      raw.scope.allow = [g];
      expect(errorsOf(raw).length, `glob ${JSON.stringify(g)}`).toBeGreaterThan(0);
    }
  });
  it('accepts a glob with .. inside a name and braces', () => {
    const raw = base();
    raw.scope.allow = ['src/a..b/**', 'src/{x,y}/*.ts'];
    expect(errorsOf(raw)).toEqual([]);
  });
  it('rejects creates paths with glob characters', () => {
    for (const p of ['src/*.ts', 'a?b', 'a[1]', 'a{b}', '!a', './a', '/a', 'a/../b']) {
      expect(errorsOf({ ...base(), creates: [p] }).length, `creates ${p}`).toBeGreaterThan(0);
    }
  });
  it('rejects limits: 51 allow globs, 21 checks, 65 argv items', () => {
    const many = base();
    many.scope.allow = Array.from({ length: 51 }, (_, i) => `d${i}/**`);
    expect(errorsOf(many).length).toBeGreaterThan(0);
    const c = base();
    c.checks = Array.from({ length: 21 }, (_, i) => ({ id: `c${i}`, label: 'l', argv: ['x'], expect: { exit: 0 } }));
    expect(errorsOf(c).length).toBeGreaterThan(0);
    const a = base();
    a.checks[0]!.argv = Array.from({ length: 65 }, () => 'x');
    expect(errorsOf(a).length).toBeGreaterThan(0);
  });
  it('rejects an expect with an unknown key, a bad exit, or an empty stdout_contains', () => {
    for (const expectValue of [{ exit: 256 }, { exit: -1 }, { exit: 1.5 }, { stdout_contains: '' }, { exit: 0, extra: 1 }, { stdout_regex: 5 }]) {
      const raw = base();
      raw.checks[0]!.expect = expectValue as never;
      expect(errorsOf(raw).length, JSON.stringify(expectValue)).toBeGreaterThan(0);
    }
  });
  it('does not check the semantics of duplicate ids (rule S5 does)', () => {
    const raw = base();
    raw.checks.push({ ...raw.checks[0]! });
    expect(errorsOf(raw)).toEqual([]);
  });
});
