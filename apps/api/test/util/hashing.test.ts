import { describe, it, expect } from 'vitest';
import { planEtag, requestHash, sha256Hex } from '../../src/util/hashing';

describe('hashing', () => {
  it('sha256Hex of a known string', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
  it('planEtag matches the auth-spec test vectors and is quoted', () => {
    expect(planEtag({ tasks: [] })).toBe('"b8cce95f94bb3842447a35cad31d68789df636e11353ab4a75179d86761d804c"');
    expect(planEtag({ b: [true, null, 'x'], a: 1 })).toBe('"eca8cfb31ab74533e1eb2f4c74d2d55dfe3c79ac704787e54be8647ea7777eb1"');
  });
  it('planEtag does not depend on key order', () => {
    expect(planEtag({ a: 1, b: 2 })).toBe(planEtag({ b: 2, a: 1 }));
  });
  it('requestHash is the unquoted lowercase hex of the canonical JSON', () => {
    expect(requestHash({ tasks: [] })).toBe('b8cce95f94bb3842447a35cad31d68789df636e11353ab4a75179d86761d804c');
    expect(requestHash({ b: [true, null, 'x'], a: 1 })).toBe('eca8cfb31ab74533e1eb2f4c74d2d55dfe3c79ac704787e54be8647ea7777eb1');
  });
});
