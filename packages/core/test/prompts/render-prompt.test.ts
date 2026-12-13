import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlaceholderTable } from '../../src/prompts/parse-placeholder-table';
import { renderPrompt, type PromptData } from '../../src/prompts/render-prompt';

const at = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
const dir = '../../../engine/prompts/';
const spec = at('../../../../docs/foundation/prompt-spec.md');
const files = { planner: 'planner.md', plan_review: 'plan-review.md', plan_revise: 'plan-revise.md', builder: 'builder.md', qa: 'qa.md' } as const;
const real: PromptData = {
  templates: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, at(dir + f)])) as PromptData['templates'],
  table: parsePlaceholderTable(spec),
};

const tiny = (tpl: string, rows: string): PromptData => ({
  templates: { planner: tpl, plan_review: tpl, plan_revise: tpl, builder: tpl, qa: tpl },
  table: parsePlaceholderTable(
    '<!-- PLACEHOLDERS:BEGIN -->\n| name | type | max_chars | truncation | used_by | source |\n| --- | --- | --- | --- | --- | --- |\n' +
      rows + '\n<!-- PLACEHOLDERS:END -->',
  ),
});
const TPL = 'doc\n<!-- SYSTEM -->\nS {{a}}\n<!-- USER -->\nU {{b}} {{a}}\n';
const ROWS = '| a | string | 10 | error | builder | s |\n| b | text | 20 | head | builder | s |';
const data = tiny(TPL, ROWS);

describe('renderPrompt golden files', () => {
  for (const name of ['builder', 'builder-merge-conflict', 'plan-review', 'plan-revise', 'planner', 'qa']) {
    it(`matches ${name}.rendered.md`, () => {
      const ex = JSON.parse(at(`${dir}examples/${name}.vars.json`));
      const out = renderPrompt(ex.kind, ex.vars, real);
      const golden = `=== SYSTEM ===\n${out.system}\n=== USER ===\n${out.user}\n`;
      expect(golden).toBe(at(`${dir}examples/${name}.rendered.md`));
    });
  }
});

describe('renderPrompt rules', () => {
  it('substitutes in one pass and never rescans inserted values', () => {
    expect(renderPrompt('builder', { a: 'x', b: '{{a}}' }, data)).toEqual({ system: 'S x', user: 'U {{a}} x' });
  });

  it('normalizes values: CRLF, NUL and trailing newlines', () => {
    expect(renderPrompt('builder', { a: 'q\u0000', b: 'l1\r\nl2\n\n' }, data)).toEqual({ system: 'S q', user: 'U l1\nl2 q' });
  });

  it('truncates a head value to its max length', () => {
    const out = renderPrompt('builder', { a: 'x', b: 'abcdefghijklmnopqrstuvwxyz' }, data);
    expect(out.user).toBe('U abcdefgh\n[truncated] x');
  });

  it('throws for an unknown kind', () => {
    expect(() => renderPrompt('nope' as never, {}, data)).toThrow('unknown prompt kind: nope');
  });

  it('throws for a missing variable, naming the first missing one', () => {
    expect(() => renderPrompt('builder', {}, data)).toThrow('missing variable: a');
    expect(() => renderPrompt('builder', { a: 'x' }, data)).toThrow('missing variable: b');
  });

  it('throws for an unexpected variable', () => {
    expect(() => renderPrompt('builder', { a: 'x', b: 'y', c: 'z' }, data)).toThrow('unexpected variable: c');
  });

  it('throws for a non-string value, an empty value and an overlong error value', () => {
    expect(() => renderPrompt('builder', { a: 5 as never, b: 'y' }, data)).toThrow('variable a must be a string');
    expect(() => renderPrompt('builder', { a: '\n\n', b: 'y' }, data)).toThrow('variable a is empty (pass "(none)" for no content)');
    expect(() => renderPrompt('builder', { a: '12345678901', b: 'y' }, data)).toThrow('variable a exceeds max 10 (length 11, truncation error)');
  });

  it('throws when a needed name has no table row', () => {
    const d = tiny(TPL, '| a | string | 10 | error | builder | s |');
    expect(() => renderPrompt('builder', { a: 'x', b: 'y' }, d)).toThrow('variable not in placeholder table: b');
  });
});
