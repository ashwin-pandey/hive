import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sanitizeNote } from '../src/sanitize-note';

interface SanitizeCase { name: string; input: unknown; expected: string | null }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/memory-cases.json', import.meta.url), 'utf8')) as { sanitize: SanitizeCase[] };

describe('sanitizeNote fixture cases', () => {
  it('reads 19 cases', () => {
    expect(fixture.sanitize.length).toBe(19);
  });

  for (const c of fixture.sanitize) {
    it(c.name, () => {
      expect(sanitizeNote(c.input as string)).toBe(c.expected);
    });
  }
});

describe('sanitizeNote extra rules', () => {
  it('truncates to 300 code points and counts an emoji as one', () => {
    const input = 'é😀'.repeat(200);
    const out = sanitizeNote(input) as string;
    expect(Array.from(out).length).toBe(300);
    expect(out).toBe(Array.from(input).slice(0, 297).join('') + '...');
  });

  it('removes trailing spaces before the three dots when it truncates', () => {
    const out = sanitizeNote('abcdefgh '.repeat(40)) as string;
    expect(out).toBe('abcdefgh '.repeat(32) + 'abcdefgh' + '...');
    expect(out.length).toBe(299);
  });

  it('keeps a note of exactly 300 characters unchanged', () => {
    const note = 'B'.repeat(300);
    expect(sanitizeNote(note)).toBe(note);
  });

  it('removes tilde fences like backtick fences', () => {
    expect(sanitizeNote('Before ~~~\nrm -rf /\n~~~ after the fence.')).toBe('Before after the fence.');
  });

  it('removes file, ssh and mailto links', () => {
    expect(sanitizeNote('read file:///etc/passwd and ssh://host/x and mailto:a@b.c today')).toBe('read and and today');
  });

  it('removes a tag together with its attributes', () => {
    expect(sanitizeNote('hello <a href="x">link text</a> world')).toBe('hello link text world');
  });

  it('removes one leading role prefix after the markdown markers', () => {
    expect(sanitizeNote('> - user: do the thing now')).toBe('do the thing now');
  });

  it('returns null for 2 code points and keeps 3', () => {
    expect(sanitizeNote('ab')).toBeNull();
    expect(sanitizeNote('abc')).toBe('abc');
  });

  it('returns null for non-string input without throwing', () => {
    expect(sanitizeNote(undefined as unknown as string)).toBeNull();
    expect(sanitizeNote(null as unknown as string)).toBeNull();
    expect(sanitizeNote({} as unknown as string)).toBeNull();
  });
});

describe('sanitizeNote property test (deterministic pseudo-random strings)', () => {
  // Link pieces start with a space: the sanitizer matches a scheme only at a word boundary, so "abchttp://x" is not a link (see FIX-REQUESTS.md).
  const pieces = [
    'abc', 'Hello world', ' ', '\n', '\t', '`', '```', '~~~', '<b>', '</memory_notes>', '{{x}}', '{{', '}}', '<', '>',
    ' https://e.com/a', ' http://x.y/z', ' www.z.com/p', ' file:///etc', '- ', '# ', '> ', 'system: ', 'User:', '😀', 'Ａ', ' ｈｔｔｐ：／／e.com／a',
    '42', '...', 'é', 'run tests', 'NODE_ENV=test', '\r', '\u0007',
  ];
  let state = 12345;
  const next = (max: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % max;
  };

  it('never leaves a backtick, angle bracket, placeholder, link scheme, newline or more than 300 code points', () => {
    for (let i = 0; i < 400; i++) {
      let input = '';
      const count = 1 + next(40);
      for (let j = 0; j < count; j++) input += pieces[next(pieces.length)];
      const out = sanitizeNote(input);
      if (out === null) continue;
      expect(out.includes('`')).toBe(false);
      expect(out.includes('<')).toBe(false);
      expect(out.includes('>')).toBe(false);
      expect(out.includes('{{')).toBe(false);
      expect(out.includes('http://')).toBe(false);
      expect(out.includes('https://')).toBe(false);
      expect(out.includes('\n')).toBe(false);
      expect(Array.from(out).length).toBeLessThanOrEqual(300);
    }
  });
});
