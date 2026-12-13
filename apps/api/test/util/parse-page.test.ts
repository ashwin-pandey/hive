import { describe, it, expect } from 'vitest';
import { parsePage } from '../../src/util/parse-page';
import { ApiError } from '../../src/errors/api-error';

const fail = (q: Record<string, unknown>, o?: { defaultLimit?: number; maxLimit?: number }): ApiError => {
  try { parsePage(q, o); } catch (e) { return e as ApiError; }
  throw new Error('expected parsePage to throw');
};

describe('parsePage', () => {
  it('defaults to limit 50 and offset 0', () => {
    expect(parsePage({})).toEqual({ limit: 50, offset: 0 });
  });
  it('reads numeric strings', () => {
    expect(parsePage({ limit: '200', offset: '10' })).toEqual({ limit: 200, offset: 10 });
    expect(parsePage({ limit: '1', offset: '0' })).toEqual({ limit: 1, offset: 0 });
  });
  it('rejects limit 201 and limit 0 with validation_failed and the field name (never clamps)', () => {
    for (const v of ['201', '0']) {
      const e = fail({ limit: v });
      expect(e.code).toBe('validation_failed');
      expect((e.extras.fields as Array<{ field: string }>)[0]!.field).toBe('limit');
    }
  });
  it('rejects non-integers and negative offsets', () => {
    expect(fail({ limit: 'abc' }).code).toBe('validation_failed');
    expect(fail({ limit: '1.5' }).code).toBe('validation_failed');
    expect(fail({ offset: '-1' }).code).toBe('validation_failed');
    expect(fail({ offset: '' }).code).toBe('validation_failed');
  });
  it('reports both bad fields in one error', () => {
    const e = fail({ limit: '0', offset: 'x' });
    expect((e.extras.fields as Array<{ field: string }>).map((f) => f.field)).toEqual(['limit', 'offset']);
  });
  it('honours defaultLimit and maxLimit options (events: 100 default, 500 max)', () => {
    expect(parsePage({}, { defaultLimit: 100, maxLimit: 500 })).toEqual({ limit: 100, offset: 0 });
    expect(parsePage({ limit: '500' }, { defaultLimit: 100, maxLimit: 500 }).limit).toBe(500);
    expect(fail({ limit: '501' }, { defaultLimit: 100, maxLimit: 500 }).code).toBe('validation_failed');
  });
});
