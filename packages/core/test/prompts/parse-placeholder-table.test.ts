import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlaceholderTable } from '../../src/prompts/parse-placeholder-table';

const spec = readFileSync(new URL('../../../../docs/foundation/prompt-spec.md', import.meta.url), 'utf8');

const small = [
  'intro',
  '<!-- PLACEHOLDERS:BEGIN -->',
  '| name | type | max_chars | truncation | used_by | source |',
  '| --- | --- | --- | --- | --- | --- |',
  '| `a_b` | string | 8 | error | planner, qa | src one |',
  '| goal | text | 4000 | head | builder | src two |',
  '<!-- PLACEHOLDERS:END -->',
].join('\n');

describe('parsePlaceholderTable', () => {
  it('parses a small table, stripping backticks and splitting used_by', () => {
    const t = parsePlaceholderTable(small);
    expect([...t.keys()]).toEqual(['a_b', 'goal']);
    expect(t.get('a_b')).toEqual({ name: 'a_b', type: 'string', max: 8, truncation: 'error', used_by: ['planner', 'qa'], source: 'src one' });
    expect(t.get('goal')?.max).toBe(4000);
  });

  it('parses the real spec table: 34 rows in order', () => {
    const t = parsePlaceholderTable(spec);
    expect(t.size).toBe(34);
    expect([...t.keys()].slice(0, 5)).toEqual(['universal_instructions', 'run_id', 'repo', 'base_branch', 'goal']);
    expect([...t.keys()][33]).toBe('qa_test_globs');
    expect(t.get('run_id')).toMatchObject({ type: 'string', max: 8, truncation: 'error', used_by: ['planner', 'builder', 'qa'] });
    expect(t.get('memory_notes')).toMatchObject({ type: 'list', max: 6500, truncation: 'tail', used_by: ['builder', 'qa'] });
  });

  it('throws when the markers are missing', () => {
    expect(() => parsePlaceholderTable('no table here')).toThrow('placeholder table markers not found');
    const reversed = '<!-- PLACEHOLDERS:END -->\n<!-- PLACEHOLDERS:BEGIN -->';
    expect(() => parsePlaceholderTable(reversed)).toThrow('placeholder table markers not found');
  });

  it('throws on a duplicate row', () => {
    const dup = small.replace('| goal | text', '| a_b | text');
    expect(() => parsePlaceholderTable(dup)).toThrow('duplicate placeholder row a_b');
  });
});
