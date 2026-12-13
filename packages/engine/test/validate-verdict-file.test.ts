import { describe, it, expect } from 'vitest';
import { validateVerdictFile } from '../src/validate-verdict-file';

const good = { verdict: 'fail', summary: 'Needs work', findings: [{ severity: 'medium', file: 'src/a.ts', line: 12, reason: 'Missing null check' }, { severity: 'info', file: null, line: null, reason: 'Nit' }], tests_added: ['test/a.test.ts'] };

describe('validateVerdictFile', () => {
  it('accepts a valid verdict and returns it', () => {
    expect(validateVerdictFile(JSON.stringify(good))).toEqual({ ok: true, value: good });
    expect(validateVerdictFile(JSON.stringify({ verdict: 'pass', summary: 'ok', findings: [], tests_added: [] })).ok).toBe(true);
  });
  it('rejects non-JSON and non-objects', () => {
    expect(validateVerdictFile('{')).toEqual({ ok: false, errors: ['$: invalid JSON'] });
    expect(validateVerdictFile('"x"')).toEqual({ ok: false, errors: ['$: must be an object'] });
  });
  it('reports missing keys in field order and an unknown verdict value', () => {
    expect(validateVerdictFile('{"verdict":"maybe"}')).toEqual({ ok: false, errors: ['$.verdict: not in enum [pass, fail]', '$.summary: required', '$.findings: required', '$.tests_added: required'] });
  });
  it('reports finding-level problems with their index', () => {
    const bad = { ...good, findings: [{ severity: 'urgent', file: 3, line: 0, reason: '' }, 'x', { severity: 'low', file: null, line: null }], extra: true };
    expect(validateVerdictFile(JSON.stringify(bad))).toEqual({ ok: false, errors: ['$.findings[0].severity: not in enum [info, low, medium, high]', '$.findings[0].file: must be a string or null', '$.findings[0].line: must be a positive integer or null', '$.findings[0].reason: must be a non-empty string', '$.findings[1]: must be an object', '$.findings[2].reason: required', '$.extra: unexpected property'] });
  });
  it('findings and tests_added must be arrays', () => {
    expect(validateVerdictFile(JSON.stringify({ ...good, findings: {}, tests_added: [1] }))).toEqual({ ok: false, errors: ['$.findings: must be an array', '$.tests_added: must be an array of strings'] });
  });
});
