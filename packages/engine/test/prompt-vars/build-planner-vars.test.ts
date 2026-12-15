import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildPlannerVars } from '../../src/prompt-vars/build-planner-vars';

const load = (n: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../prompts/examples/${n}.vars.json`, import.meta.url)), 'utf8')).vars as Record<string, string>;
const planner = load('planner');
const files = planner.repo_files!.split('\n');
const run = { id: 'r-4kx9m2', repo: 'acme/inventory-api', base_branch: 'main', goal: planner.goal! } as never;
const input = { universal: planner.universal_instructions!, run, fast_test: ['pnpm', 'test'], repo_files: files, readme: planner.readme_excerpt!, plan_json: null, gaps: [] as string[], user_guidance: planner.user_guidance!, builder_models: planner.builder_models!, builder_commands: planner.builder_commands! };

describe('buildPlannerVars', () => {
  it('planner matches the golden planner.vars.json', () => {
    expect(buildPlannerVars('planner', input)).toEqual(planner);
  });
  it('plan_review matches the golden plan-review.vars.json', () => {
    const g = load('plan-review');
    expect(buildPlannerVars('plan_review', { ...input, plan_json: g.plan_json! })).toEqual(g);
  });
  it('plan_revise matches the golden plan-revise.vars.json (gaps and user_guidance as the golden has them)', () => {
    const g = load('plan-revise');
    const gaps = g.gaps === '(none)' ? [] : g.gaps!.split('\n').map((l) => l.replace(/^- /, ''));
    const guidance = g.user_guidance === '(none)' ? null : g.user_guidance!;
    expect(buildPlannerVars('plan_revise', { ...input, plan_json: g.plan_json!, gaps, user_guidance: guidance })).toEqual(g);
  });
  it('empty lists, a missing readme and missing guidance become (none)', () => {
    const v = buildPlannerVars('planner', { ...input, repo_files: [], readme: null, user_guidance: null });
    expect(v.repo_files).toBe('(none)');
    expect(v.readme_excerpt).toBe('(none)');
    expect(v.user_guidance).toBe('(none)');
    expect(Object.keys(v).sort()).toEqual(['base_branch', 'builder_commands', 'builder_models', 'fast_test', 'goal', 'readme_excerpt', 'repo', 'repo_files', 'run_id', 'universal_instructions', 'user_guidance']);
  });
  it('plan_revise formats gaps as a dash list and has exactly its seven variables', () => {
    const v = buildPlannerVars('plan_revise', { ...input, plan_json: '{"tasks":[]}', gaps: ['t2: check passes without the behavior', 'second'], user_guidance: null });
    expect(v.gaps).toBe('- t2: check passes without the behavior\n- second');
    expect(Object.keys(v).sort()).toEqual(['fast_test', 'gaps', 'goal', 'plan_json', 'repo_files', 'universal_instructions', 'user_guidance']);
  });
  it('plan_review has exactly its five variables', () => {
    expect(Object.keys(buildPlannerVars('plan_review', { ...input, plan_json: '{}' })).sort()).toEqual(['fast_test', 'goal', 'plan_json', 'repo_files', 'universal_instructions']);
  });
  it('throws when plan_json is needed and missing', () => {
    expect(() => buildPlannerVars('plan_review', input)).toThrow('plan_json missing');
  });
});
