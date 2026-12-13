import { describe, it, expect } from 'vitest';
import { resolveCursor } from '../../src/sse/resolve-cursor';
import { ApiError } from '../../src/errors/api-error';

const fail = (a: unknown, l: unknown): ApiError => { try { resolveCursor(a, l); } catch (e) { return e as ApiError; } throw new Error('expected throw'); };

describe('resolveCursor', () => {
  it('no cursor when neither is given', () => {
    expect(resolveCursor(undefined, undefined)).toBeNull();
  });
  it('uses after when only after is given (0 is a cursor)', () => {
    expect(resolveCursor('41', undefined)).toBe(41);
    expect(resolveCursor('0', undefined)).toBe(0);
  });
  it('uses Last-Event-ID when only it is given', () => {
    expect(resolveCursor(undefined, '44')).toBe(44);
  });
  it('Last-Event-ID wins over after, even when smaller', () => {
    expect(resolveCursor('41', '44')).toBe(44);
    expect(resolveCursor('50', '3')).toBe(3);
  });
  it('422 validation_failed for a malformed value, naming the field, even if the other is valid', () => {
    for (const bad of ['-1', 'abc', '1.5', '', ' 3']) {
      expect((fail(bad, undefined).extras.fields as any[])[0].field).toBe('after');
      expect((fail(undefined, bad).extras.fields as any[])[0].field).toBe('Last-Event-ID');
    }
    expect(fail('x', '5').code).toBe('validation_failed');
    expect(fail(['1', '2'], undefined).code).toBe('validation_failed');
  });
});
