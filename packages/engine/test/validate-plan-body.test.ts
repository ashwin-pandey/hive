import { describe, it, expect } from 'vitest';
import { validatePlanBody } from '../src/validate-plan-body';
import { validateReviewJson } from '../src/validate-review-json';
import { defaultContract } from '../src/testing/seed';

const task = (n: number, deps: number[] = [], allow = [`src/t${n}/**`]) => ({ n, title: `Task ${n}`, phase: 'core', description: `Do ${n}`, deps, owns_shared: [] as string[], contract: { ...defaultContract(), scope: { allow, deny: [] } } });

describe('validatePlanBody', () => {
  it('accepts a valid two-task plan and returns the body', () => {
    const body = { tasks: [task(1), task(2, [1])] };
    expect(validatePlanBody(body)).toEqual({ ok: true, body });
  });
  it('keeps a valid plan title and rejects an empty, non-string or over-long one', () => {
    const body = { title: 'Add audio and a Top 5 panel', tasks: [task(1)] };
    expect(validatePlanBody(body)).toEqual({ ok: true, body });
    for (const bad of ['', 5, 'x'.repeat(81)]) {
      expect(validatePlanBody({ title: bad, tasks: [task(1)] })).toEqual({ ok: false, errors: ['$.title: must be a non-empty string of at most 80 characters'] });
    }
  });
  it('rejects non-objects, a missing or empty tasks list', () => {
    expect(validatePlanBody(null)).toEqual({ ok: false, errors: ['$: must be an object'] });
    expect(validatePlanBody({})).toEqual({ ok: false, errors: ['$.tasks: must be a non-empty array'] });
    expect(validatePlanBody({ tasks: [] })).toEqual({ ok: false, errors: ['$.tasks: must be a non-empty array'] });
  });
  it('reports task shape problems with the task index', () => {
    const bad = { tasks: [{ ...task(1), title: '' }, { ...task(2), deps: 'x' }, { n: 3 }] };
    const r = validatePlanBody(bad);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors).toEqual(expect.arrayContaining(['$.tasks[0].title: must be a non-empty string', '$.tasks[1].deps: must be an array of integers']));
    expect(!r.ok && r.errors.some((e) => e.startsWith('$.tasks[2].'))).toBe(true);
  });
  it('reports a contract error from the exit package with the task index', () => {
    const bad = { tasks: [{ ...task(1), contract: { scope: { allow: [], deny: [] } } }] };
    const r = validatePlanBody(bad);
    expect(!r.ok && r.errors.some((e) => e.startsWith('$.tasks[0].contract: '))).toBe(true);
  });
  it('semantic checks: numbers must be unique and contiguous from 1, no cycles, no unknown deps, no overlapping scopes', () => {
    expect(validatePlanBody({ tasks: [task(1), task(3, [], ['src/c/**'])] })).toEqual({ ok: false, errors: ['task numbers must be unique and contiguous from 1'] });
    expect(validatePlanBody({ tasks: [task(1, [2]), task(2, [1], ['src/b/**'])] })).toEqual({ ok: false, errors: ['dependency cycle: 1 -> 2'] });
    expect(validatePlanBody({ tasks: [task(1, [9])] })).toEqual({ ok: false, errors: ['task 1 depends on unknown task 9'] });
    expect(validatePlanBody({ tasks: [task(1, [], ['src/**']), task(2, [], ['src/a/**'])] })).toEqual({ ok: false, errors: ['tasks 1 and 2 overlap: src/** and src/a/**'] });
  });
});
describe('validateReviewJson', () => {
  it('accepts {gaps: string[], ok: boolean}', () => {
    expect(validateReviewJson({ gaps: ['t2: weak check'], ok: false })).toEqual({ ok: true, review: { gaps: ['t2: weak check'], ok: false } });
    expect(validateReviewJson({ gaps: [], ok: true }).ok).toBe(true);
  });
  it('rejects other shapes', () => {
    expect(validateReviewJson({ gaps: 'x', ok: true })).toEqual({ ok: false, errors: ['$.gaps: must be an array of strings'] });
    expect(validateReviewJson({ gaps: [], ok: 'yes' })).toEqual({ ok: false, errors: ['$.ok: must be a boolean'] });
    expect(validateReviewJson(5)).toEqual({ ok: false, errors: ['$: must be an object'] });
    expect(validateReviewJson({ ok: true })).toEqual({ ok: false, errors: ['$.gaps: required'] });
  });
});
