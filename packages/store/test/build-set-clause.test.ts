import { describe, expect, it } from 'vitest';
import { buildSetClause } from '../src/build-set-clause';

describe('buildSetClause', () => {
  it('builds "col = ?" pairs and params in patch order', () => {
    expect(buildSetClause({ state: 'ready', attempt: 2 }, ['state', 'attempt', 'updated_at'])).toEqual({
      sql: 'state = ?, attempt = ?',
      params: ['ready', 2],
    });
  });

  it('skips keys whose value is undefined', () => {
    expect(buildSetClause({ wait_until: undefined, attempt: 1 }, ['wait_until', 'attempt'])).toEqual({ sql: 'attempt = ?', params: [1] });
  });

  it('returns an empty clause for an empty patch', () => {
    expect(buildSetClause({}, ['state'])).toEqual({ sql: '', params: [] });
    expect(buildSetClause({ state: undefined }, ['state'])).toEqual({ sql: '', params: [] });
  });

  it('keeps null as SQL null', () => {
    expect(buildSetClause({ wait_reason: null }, ['wait_reason'])).toEqual({ sql: 'wait_reason = ?', params: [null] });
  });

  it('serializes json columns with JSON.stringify but keeps null as null', () => {
    expect(buildSetClause({ fast_test: ['pnpm', 'test'] }, ['fast_test'], ['fast_test'])).toEqual({
      sql: 'fast_test = ?',
      params: ['["pnpm","test"]'],
    });
    expect(buildSetClause({ fast_test: null }, ['fast_test'], ['fast_test'])).toEqual({ sql: 'fast_test = ?', params: [null] });
  });

  it('does not serialize a column that is not listed as json', () => {
    expect(buildSetClause({ goal: 'text' }, ['goal'], ['fast_test'])).toEqual({ sql: 'goal = ?', params: ['text'] });
  });

  it('turns booleans into 1 and 0', () => {
    expect(buildSetClause({ a: true, b: false }, ['a', 'b'])).toEqual({ sql: 'a = ?, b = ?', params: [1, 0] });
  });

  it('throws "unknown column: <name>" for a key that is not allowed', () => {
    expect(() => buildSetClause({ id: 'x' }, ['state'])).toThrow('unknown column: id');
    expect(() => buildSetClause({ state: 'ready', evil: 1 }, ['state'])).toThrow('unknown column: evil');
  });
});
