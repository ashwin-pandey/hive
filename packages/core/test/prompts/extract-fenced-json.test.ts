import { describe, expect, it } from 'vitest';
import { extractFencedJson } from '../../src/prompts/extract-fenced-json';

const fence = '```';

describe('extractFencedJson', () => {
  it('parses a single json block', () => {
    expect(extractFencedJson(`text\n${fence}json\n{"a":1}\n${fence}\nbye`)).toEqual({ a: 1 });
  });

  it('uses the last json block when there are several', () => {
    const t = `${fence}json\n{"a":1}\n${fence}\nmore\n${fence}json\n[1,2]\n${fence}`;
    expect(extractFencedJson(t)).toEqual([1, 2]);
  });

  it('handles a multi-line pretty-printed block', () => {
    expect(extractFencedJson(`${fence}json\n{\n  "x": [1, 2],\n  "y": null\n}\n${fence}`)).toEqual({ x: [1, 2], y: null });
  });

  it('returns null when there is no json block', () => {
    expect(extractFencedJson('no fences')).toBeNull();
    expect(extractFencedJson(`${fence}ts\nconst a = 1;\n${fence}`)).toBeNull();
    expect(extractFencedJson('')).toBeNull();
  });

  it('returns null when the last block does not parse (earlier valid blocks are not used)', () => {
    const t = `${fence}json\n{"a":1}\n${fence}\n${fence}json\n{bad\n${fence}`;
    expect(extractFencedJson(t)).toBeNull();
  });

  it('returns a parsed JSON null as null and a number as a number', () => {
    expect(extractFencedJson(`${fence}json\nnull\n${fence}`)).toBeNull();
    expect(extractFencedJson(`${fence}json\n42\n${fence}`)).toBe(42);
  });
});
