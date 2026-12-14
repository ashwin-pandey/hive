import { describe, expect, it } from 'vitest';
import { parsePlaceholderTable } from '@orch/core/prompts/parse-placeholder-table';
import { renderPrompt } from '@orch/core/prompts/render-prompt';
import type { PromptData } from '@orch/core/prompts/render-prompt';
import { readFileSync } from 'node:fs';
import { createPlannerPromptStore, plannerPromptProblem } from '../src/planner-prompt-store';
import { PROMPT_VAR_NAMES } from '../src/prompt-vars/prompt-var-names';

const planner = readFileSync(new URL('../prompts/planner.md', import.meta.url), 'utf8');
const spec = readFileSync(new URL('../../../docs/foundation/prompt-spec.md', import.meta.url), 'utf8');
const mk = (): PromptData => ({ templates: { planner, plan_review: '', plan_revise: '', builder: '', qa: '' }, table: parsePlaceholderTable(spec) });

function memFs(files: Record<string, string> = {}) {
  const f = { ...files };
  return {
    files: f,
    readFile: async (p: string) => { if (!(p in f)) throw new Error('ENOENT'); return f[p]!; },
    writeFile: async (p: string, d: string) => { f[p] = d; },
    exists: async (p: string) => p in f,
    mkdir: async () => undefined,
    rm: async (p: string) => { delete f[p]; },
    rename: async (a: string, b: string) => { f[b] = f[a]!; delete f[a]; },
  } as never;
}

describe('plannerPromptProblem', () => {
  it('accepts the packaged template', () => expect(plannerPromptProblem(planner, mk())).toBeNull());
  it('rejects empty text, missing markers, a missing placeholder and an unknown one', () => {
    expect(plannerPromptProblem('  ', mk())).toMatch(/empty/);
    expect(plannerPromptProblem('hello', mk())).toMatch(/SYSTEM marker/);
    expect(plannerPromptProblem(planner.replace('{{goal}}', 'the goal'), mk())).toMatch(/Missing placeholders: \{\{goal\}\}/);
    expect(plannerPromptProblem(planner + '\n{{nope}}', mk())).toMatch(/Unknown placeholders: \{\{nope\}\}/);
  });
});

describe('createPlannerPromptStore', () => {
  it('starts on the default, saves an edit to disk and uses it for the next render', async () => {
    const data = mk();
    const fs = memFs();
    const store = await createPlannerPromptStore({ fs, home: '/h', data });
    expect(store.get()).toMatchObject({ is_default: true, placeholders: PROMPT_VAR_NAMES.planner });
    const edited = planner.replace('You are the PLANNER.', 'You are the PLANNER. Prefer small TypeScript projects.');
    const v = await store.set(edited);
    expect(v.is_default).toBe(false);
    expect((fs as never as { files: Record<string, string> }).files['/h/prompts/planner.md']).toBe(edited);
    const vars = Object.fromEntries(PROMPT_VAR_NAMES.planner.map((n) => [n, 'x']));
    expect(renderPrompt('planner', vars, data).system).toContain('Prefer small TypeScript projects.');
  });
  it('an invalid edit is rejected and nothing is saved', async () => {
    const data = mk();
    const fs = memFs();
    const store = await createPlannerPromptStore({ fs, home: '/h', data });
    await expect(store.set('nope')).rejects.toMatchObject({ name: 'PlannerPromptError' });
    expect(store.get().is_default).toBe(true);
    expect(await fs.exists('/h/prompts/planner.md')).toBe(false);
  });
  it('loads a saved edit at startup, ignores an invalid one, and reset restores the default', async () => {
    const edited = planner.replace('You are the PLANNER.', 'You are the PLANNER, edited.');
    const data = mk();
    const store = await createPlannerPromptStore({ fs: memFs({ '/h/prompts/planner.md': edited }), home: '/h', data });
    expect(store.get()).toMatchObject({ is_default: false, text: edited });
    expect((await store.reset()).is_default).toBe(true);
    expect(data.templates.planner).toBe(planner);
    const warns: string[] = [];
    const bad = mk();
    const s2 = await createPlannerPromptStore({ fs: memFs({ '/h/prompts/planner.md': 'broken' }), home: '/h', data: bad, warn: (m) => warns.push(m) });
    expect(s2.get().is_default).toBe(true);
    expect(warns).toHaveLength(1);
  });
});
