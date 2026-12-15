import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PROMPT_VAR_NAMES } from '../src/prompt-vars/prompt-var-names';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const FILES: Record<string, string> = { planner: 'planner', plan_review: 'plan-review', plan_revise: 'plan-revise', builder: 'builder', qa: 'qa' };
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)].map((m) => m[1]!))].sort();

describe('PROMPT_VAR_NAMES', () => {
  it('has the five kinds with 11, 5, 7, 21 and 16 variables, each list sorted and unique', () => {
    expect(Object.keys(PROMPT_VAR_NAMES).sort()).toEqual(['builder', 'plan_review', 'plan_revise', 'planner', 'qa']);
    expect(PROMPT_VAR_NAMES.planner.length).toBe(11);
    expect(PROMPT_VAR_NAMES.plan_review.length).toBe(5);
    expect(PROMPT_VAR_NAMES.plan_revise.length).toBe(7);
    expect(PROMPT_VAR_NAMES.builder.length).toBe(21);
    expect(PROMPT_VAR_NAMES.qa.length).toBe(16);
    for (const names of Object.values(PROMPT_VAR_NAMES)) expect(names).toEqual([...new Set(names)].sort());
  });
  it.each(Object.keys(FILES))('the packaged template of %s uses exactly these placeholders', (kind) => {
    const text = read(`../prompts/${FILES[kind]}.md`);
    expect(placeholders(text)).toEqual(PROMPT_VAR_NAMES[kind as keyof typeof PROMPT_VAR_NAMES]);
  });
  it('matches the used_by column of the placeholder table in the prompt spec', () => {
    const spec = read('../../../docs/foundation/prompt-spec.md');
    const table = spec.split('<!-- PLACEHOLDERS:BEGIN -->')[1]!.split('<!-- PLACEHOLDERS:END -->')[0]!;
    const byKind: Record<string, string[]> = { planner: [], plan_review: [], plan_revise: [], builder: [], qa: [] };
    for (const line of table.split('\n')) {
      const cells = line.split('|').map((c) => c.trim());
      if (cells.length < 7 || cells[1] === 'name' || cells[1]!.startsWith('---')) continue;
      for (const kind of cells[5]!.split(',').map((k) => k.trim())) byKind[kind]!.push(cells[1]!);
    }
    for (const kind of Object.keys(byKind)) expect([...byKind[kind]!].sort()).toEqual(PROMPT_VAR_NAMES[kind as keyof typeof PROMPT_VAR_NAMES]);
  });
  it('the packaged default universal instructions file exists, is not empty and fits the 2000 character budget', () => {
    const text = read('../prompts/universal-default.md');
    expect(text.trim().length).toBeGreaterThan(100);
    expect(text.length).toBeLessThanOrEqual(2000);
  });
});
