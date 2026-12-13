import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { parseWith } from '../../src/util/parse-with';
import { ApiError } from '../../src/errors/api-error';

const schema = z.strictObject({ goal: z.string().min(1), n: z.number().int().optional() });
const fail = (v: unknown, f?: string): ApiError => {
  try { parseWith(schema, v, f); } catch (e) { return e as ApiError; }
  throw new Error('expected parseWith to throw');
};

describe('parseWith', () => {
  it('returns the parsed value', () => {
    expect(parseWith(schema, { goal: 'x', n: 2 })).toEqual({ goal: 'x', n: 2 });
  });
  it('throws validation_failed with one field entry per issue, path joined by dots', () => {
    const e = fail({ goal: '', n: 1.5 });
    expect(e.code).toBe('validation_failed');
    const fields = e.extras.fields as Array<{ field: string; message: string }>;
    expect(fields.map((f) => f.field).sort()).toEqual(['goal', 'n']);
    expect(fields.every((f) => typeof f.message === 'string' && f.message.length > 0)).toBe(true);
  });
  it('rejects unknown properties', () => {
    const e = fail({ goal: 'x', extra: 1 });
    expect(e.code).toBe('validation_failed');
    expect((e.extras.fields as unknown[]).length).toBeGreaterThan(0);
  });
  it('uses "body" as the field when the issue path is empty, or the given name', () => {
    expect((fail(5).extras.fields as Array<{ field: string }>)[0]!.field).toBe('body');
    expect((fail(5, 'query').extras.fields as Array<{ field: string }>)[0]!.field).toBe('query');
  });
});
