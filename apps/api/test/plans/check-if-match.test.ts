import { describe, it, expect } from 'vitest';
import { checkIfMatch, readIfMatch } from '../../src/plans/check-if-match';
import { ApiError } from '../../src/errors/api-error';

const ETAG = '"b8cce95f94bb3842447a35cad31d68789df636e11353ab4a75179d86761d804c"';

describe('readIfMatch', () => {
  it('returns the header value', () => {
    expect(readIfMatch(ETAG)).toBe(ETAG);
  });
  it('422 validation_failed with field If-Match when missing, empty or not a string', () => {
    for (const v of [undefined, '', ['a', 'b']]) {
      try { readIfMatch(v); throw new Error('no throw'); } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        expect((e as ApiError).code).toBe('validation_failed');
        expect(((e as ApiError).extras.fields as any[])[0].field).toBe('If-Match');
      }
    }
  });
});

describe('checkIfMatch', () => {
  it('passes on an exact string match', () => {
    expect(() => checkIfMatch(ETAG, ETAG)).not.toThrow();
  });
  it('412 precondition_failed with current_etag on any difference, including * and weak forms', () => {
    for (const given of ['"other"', '*', 'W/' + ETAG, ETAG.slice(1, -1)]) {
      try { checkIfMatch(given, ETAG); throw new Error('no throw'); } catch (e) {
        expect((e as ApiError).code).toBe('precondition_failed');
        expect((e as ApiError).extras).toEqual({ current_etag: ETAG });
      }
    }
  });
});
