import { describe, expect, it } from 'vitest';
import { createPromptOps } from '../../src/prompts/create-prompt-ops';
import { parsePlaceholderTable } from '../../src/prompts/parse-placeholder-table';
import { renderPrompt, type PromptData } from '../../src/prompts/render-prompt';

const tpl = 'doc\n<!-- SYSTEM -->\nS {{a}}\n<!-- USER -->\nU {{a}}\n';
const data: PromptData = {
  templates: { planner: tpl, plan_review: tpl, plan_revise: tpl, builder: tpl, qa: tpl },
  table: parsePlaceholderTable(
    '<!-- PLACEHOLDERS:BEGIN -->\n| name | type | max_chars | truncation | used_by | source |\n| --- | --- | --- | --- | --- | --- |\n| a | string | 10 | error | builder | s |\n<!-- PLACEHOLDERS:END -->',
  ),
};

describe('createPromptOps', () => {
  it('renders through the supplied data', () => {
    const ops = createPromptOps(data);
    expect(ops.renderPrompt('qa', { a: 'v' })).toEqual({ system: 'S v', user: 'U v' });
  });

  it('gives the same result as renderPrompt', () => {
    expect(createPromptOps(data).renderPrompt('builder', { a: 'z' })).toEqual(renderPrompt('builder', { a: 'z' }, data));
  });

  it('propagates renderPrompt errors', () => {
    const ops = createPromptOps(data);
    expect(() => ops.renderPrompt('builder', {})).toThrow('missing variable: a');
    expect(() => ops.renderPrompt('x' as never, {})).toThrow('unknown prompt kind: x');
  });
});
