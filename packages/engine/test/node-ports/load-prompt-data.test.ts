import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createNodeFs } from '@orch/git/exec/node-fs';
import { loadPromptData } from '../../src/node-ports/load-prompt-data';

const promptsDir = fileURLToPath(new URL('../../prompts', import.meta.url));
const specPath = fileURLToPath(new URL('../../../../docs/foundation/prompt-spec.md', import.meta.url));
const fs = createNodeFs();

describe('loadPromptData', () => {
  it('reads the five templates by kind, the placeholder table and the universal default', async () => {
    const a = await loadPromptData({ fs, promptsDir, specPath });
    expect(Object.keys(a.data.templates).sort()).toEqual(['builder', 'plan_review', 'plan_revise', 'planner', 'qa']);
    expect(a.data.templates.builder).toBe(readFileSync(promptsDir + '/builder.md', 'utf8'));
    expect(a.data.templates.plan_review).toBe(readFileSync(promptsDir + '/plan-review.md', 'utf8'));
    expect(a.data.templates.plan_revise).toBe(readFileSync(promptsDir + '/plan-revise.md', 'utf8'));
    expect(a.universalDefault).toBe(readFileSync(promptsDir + '/universal-default.md', 'utf8'));
  });
  it('the table has the rows of prompt-spec section 3', async () => {
    const a = await loadPromptData({ fs, promptsDir, specPath });
    expect(a.data.table.get('goal')).toMatchObject({ name: 'goal', type: 'text', max: 8000, truncation: 'head' });
    expect(a.data.table.get('run_id')).toMatchObject({ type: 'string', max: 8, truncation: 'error' });
    expect(a.data.table.size).toBeGreaterThan(15);
  });
  it('a missing template file rejects with a message naming the file', async () => {
    await expect(loadPromptData({ fs, promptsDir: promptsDir + '/nope', specPath })).rejects.toThrow('planner.md');
  });
});
