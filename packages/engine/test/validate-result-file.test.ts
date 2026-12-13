import { describe, it, expect } from 'vitest';
import { validateResultFile } from '../src/validate-result-file';

const good = { status: 'done', summary: 'Implemented it', files_changed: ['src/a.ts'], notes_for_memory: ['use pnpm'], open_questions: [], assumptions: ['node 20'] };

describe('validateResultFile', () => {
  it('accepts a valid result and returns the parsed value', () => {
    expect(validateResultFile(JSON.stringify(good))).toEqual({ ok: true, value: good });
  });
  it('accepts blocked and needs_input with a question', () => {
    expect(validateResultFile(JSON.stringify({ ...good, status: 'blocked' })).ok).toBe(true);
    expect(validateResultFile(JSON.stringify({ ...good, status: 'needs_input', open_questions: ['Which DB?'] })).ok).toBe(true);
  });
  it('scenario 15: {"status":"finished"} gives the status error first, then every missing key', () => {
    const r = validateResultFile('{"status":"finished"}');
    expect(r).toEqual({ ok: false, errors: ['$.status: not in enum [done, blocked, needs_input]', '$.summary: required', '$.files_changed: required', '$.notes_for_memory: required', '$.open_questions: required', '$.assumptions: required'] });
  });
  it('rejects text that is not JSON or not an object', () => {
    expect(validateResultFile('not json')).toEqual({ ok: false, errors: ['$: invalid JSON'] });
    expect(validateResultFile('[1]')).toEqual({ ok: false, errors: ['$: must be an object'] });
    expect(validateResultFile('')).toEqual({ ok: false, errors: ['$: invalid JSON'] });
  });
  it('checks field types, empty summary and unknown keys (unknown keys last, in input order)', () => {
    const r = validateResultFile(JSON.stringify({ ...good, summary: '', files_changed: 'x', assumptions: [1], extra: 1, another: 2 }));
    expect(r).toEqual({ ok: false, errors: ['$.summary: must be a non-empty string', '$.files_changed: must be an array of strings', '$.assumptions: must be an array of strings', '$.extra: unexpected property', '$.another: unexpected property'] });
  });
  it('needs_input without an open question is invalid', () => {
    expect(validateResultFile(JSON.stringify({ ...good, status: 'needs_input' }))).toEqual({ ok: false, errors: ['$.open_questions: needs_input requires at least one question'] });
  });
});
