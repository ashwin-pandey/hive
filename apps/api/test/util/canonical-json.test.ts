import { describe, it, expect } from 'vitest';
import { canonicalJson } from '../../src/util/canonical-json';

describe('canonicalJson', () => {
  it('sorts object keys recursively and keeps array order', () => {
    expect(canonicalJson({ b: [true, null, 'x'], a: 1 })).toBe('{"a":1,"b":[true,null,"x"]}');
    expect(canonicalJson({ z: { y: 2, x: 1 }, a: [{ d: 1, c: 2 }] })).toBe('{"a":[{"c":2,"d":1}],"z":{"x":1,"y":2}}');
  });
  it('serializes scalars with JSON.stringify and has no whitespace', () => {
    expect(canonicalJson('a"b')).toBe('"a\\"b"');
    expect(canonicalJson(1.5)).toBe('1.5');
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson([])).toBe('[]');
    expect(canonicalJson({})).toBe('{}');
  });
  it('sorts keys by UTF-16 code unit order (uppercase before lowercase)', () => {
    expect(canonicalJson({ b: 1, B: 2, a: 3 })).toBe('{"B":2,"a":3,"b":1}');
  });
  it('drops keys whose value is undefined', () => {
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
});
