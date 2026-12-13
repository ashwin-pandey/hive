import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { VerdictError } from '../src/verdict-error';
import { normalizeVerdict } from '../src/normalize-verdict';

const dir = fileURLToPath(new URL('../../contract/schemas/examples/', import.meta.url));
const load = (name: string): unknown => JSON.parse(readFileSync(dir + name, 'utf8'));
const names = (prefix: string) => readdirSync(dir).filter((f) => f.startsWith(prefix)).sort();
const base = () => ({ verdict: 'pass', summary: 'ok', findings: [] as unknown[], tests_added: [] as unknown[] });

describe('normalizeVerdict: examples from the schema folder', () => {
  for (const f of names('verdict-valid-')) {
    it(`accepts ${f} unchanged`, () => {
      const raw = load(f);
      expect(normalizeVerdict(raw)).toEqual(raw);
    });
  }
  for (const f of names('verdict-invalid-')) {
    it(`rejects ${f} with a VerdictError`, () => {
      expect(() => normalizeVerdict(load(f))).toThrow(VerdictError);
    });
  }
});

describe('normalizeVerdict: truncation (the orchestrator never fails on overlong content)', () => {
  it('cuts summary to 2000 and reason to 1000', () => {
    const raw = { ...base(), summary: 's'.repeat(2500), findings: [{ severity: 'low', file: 'a.ts', line: 3, reason: 'r'.repeat(1500) }] };
    const v = normalizeVerdict(raw);
    expect(v.summary).toBe('s'.repeat(2000));
    expect(v.findings[0]!.reason).toBe('r'.repeat(1000));
  });
  it('cuts file and tests_added items to 300', () => {
    const raw = { ...base(), findings: [{ severity: 'info', file: 'f'.repeat(400), line: null, reason: 'x' }], tests_added: ['t'.repeat(400)] };
    const v = normalizeVerdict(raw);
    expect(v.findings[0]!.file).toBe('f'.repeat(300));
    expect(v.tests_added[0]).toBe('t'.repeat(300));
  });
  it('keeps a null file and a null line', () => {
    const v = normalizeVerdict({ ...base(), findings: [{ severity: 'info', file: null, line: null, reason: 'x' }] });
    expect(v.findings[0]).toEqual({ severity: 'info', file: null, line: null, reason: 'x' });
  });
  it('keeps the first 50 findings and the first 50 tests_added', () => {
    const findings = Array.from({ length: 60 }, (_, i) => ({ severity: 'info', file: null, line: null, reason: `r${i}` }));
    const tests = Array.from({ length: 60 }, (_, i) => `t${i}`);
    const v = normalizeVerdict({ ...base(), findings, tests_added: tests });
    expect(v.findings).toHaveLength(50);
    expect(v.findings[49]!.reason).toBe('r49');
    expect(v.tests_added).toHaveLength(50);
    expect(v.tests_added[49]).toBe('t49');
  });
  it('does not change its input', () => {
    const raw = { ...base(), summary: 's'.repeat(2500) };
    normalizeVerdict(raw);
    expect(raw.summary).toHaveLength(2500);
  });
});

describe('normalizeVerdict: errors', () => {
  const errorsOf = (raw: unknown): string[] => {
    try { normalizeVerdict(raw); } catch (e) { if (e instanceof VerdictError) return e.errors; throw e; }
    return [];
  };
  it('rejects non-objects and missing keys', () => {
    for (const raw of [null, 'x', 5, [], undefined]) expect(() => normalizeVerdict(raw)).toThrow(VerdictError);
    expect(errorsOf({ verdict: 'pass', summary: 'ok', findings: [] }).some((e) => e.startsWith('$.tests_added'))).toBe(true);
  });
  it('rejects an empty summary, line 0, a bad severity and a bad verdict value', () => {
    expect(errorsOf({ ...base(), summary: '' }).some((e) => e.startsWith('$.summary'))).toBe(true);
    expect(errorsOf({ ...base(), findings: [{ severity: 'low', file: null, line: 0, reason: 'x' }] }).some((e) => e.startsWith('$.findings[0].line'))).toBe(true);
    expect(errorsOf({ ...base(), findings: [{ severity: 'critical', file: null, line: null, reason: 'x' }] }).some((e) => e.startsWith('$.findings[0].severity'))).toBe(true);
    expect(errorsOf({ ...base(), verdict: 'maybe' }).some((e) => e.startsWith('$.verdict'))).toBe(true);
  });
  it('rejects an empty reason after truncation is applied (truncation never empties a string)', () => {
    expect(errorsOf({ ...base(), findings: [{ severity: 'low', file: null, line: null, reason: '' }] }).length).toBeGreaterThan(0);
  });
  it('rejects extra properties', () => {
    expect(errorsOf({ ...base(), confidence: 0.9 }).length).toBeGreaterThan(0);
  });
});
