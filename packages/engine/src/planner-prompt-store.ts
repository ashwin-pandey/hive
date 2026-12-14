import type { Fs } from '@orch/core/ports';
import type { PromptData } from '@orch/core/prompts/render-prompt';
import { renderPrompt } from '@orch/core/prompts/render-prompt';
import { placeholdersOf } from '@orch/core/prompts/placeholders-of';
import { splitTemplate } from '@orch/core/prompts/split-template';
import { PROMPT_VAR_NAMES } from './prompt-vars/prompt-var-names';

export const MAX_PLANNER_PROMPT_CHARS = 60000;

export interface PlannerPromptView {
  /** The template in use: the saved edit, or the packaged default. */
  text: string;
  default_text: string;
  is_default: boolean;
  /** Placeholders the template must contain, each exactly once or more, and no others. */
  placeholders: string[];
}

export interface PlannerPromptStore {
  get(): PlannerPromptView;
  /** Validates, saves to disk and uses it from the next planner session. Rejects with a PlannerPromptError. */
  set(text: string): Promise<PlannerPromptView>;
  /** Removes the saved edit and goes back to the packaged default. */
  reset(): Promise<PlannerPromptView>;
}

export class PlannerPromptError extends Error {
  override readonly name = 'PlannerPromptError';
}

/** Why `text` cannot be the planner template, or null when it can. */
export function plannerPromptProblem(text: string, data: PromptData): string | null {
  if (text.trim() === '') return 'The prompt is empty.';
  if (text.length > MAX_PLANNER_PROMPT_CHARS) return `The prompt is longer than ${MAX_PLANNER_PROMPT_CHARS} characters.`;
  try {
    splitTemplate(text);
  } catch (e) {
    return (e instanceof Error ? e.message : String(e)) + ' (lines `<!-- SYSTEM -->` and `<!-- USER -->`, each on its own line).';
  }
  const required = PROMPT_VAR_NAMES.planner;
  const used = new Set(placeholdersOf(text));
  const missing = required.filter((n) => !used.has(n));
  const unknown = [...used].filter((n) => !required.includes(n));
  if (missing.length > 0) return 'Missing placeholders: ' + missing.map((n) => `{{${n}}}`).join(', ') + '. Every placeholder must stay in the prompt.';
  if (unknown.length > 0) return 'Unknown placeholders: ' + unknown.map((n) => `{{${n}}}`).join(', ') + '. Only the placeholders listed on this page exist.';
  try {
    renderPrompt('planner', Object.fromEntries(required.map((n) => [n, 'x'])), { ...data, templates: { ...data.templates, planner: text } });
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return null;
}

/**
 * The planner prompt the person can edit. It lives in <home>/prompts/planner.md; the prompt data that the engine renders from is
 * updated in place, so a saved edit applies to the next planner session without a restart.
 */
export async function createPlannerPromptStore(a: { fs: Fs; home: string; data: PromptData; warn?: (msg: string) => void }): Promise<PlannerPromptStore> {
  const file = a.home + '/prompts/planner.md';
  const defaultText = a.data.templates.planner;
  let custom = false;

  if (await a.fs.exists(file)) {
    const saved = await a.fs.readFile(file);
    const problem = plannerPromptProblem(saved, a.data);
    if (problem === null) {
      a.data.templates.planner = saved;
      custom = true;
    } else {
      a.warn?.('planner prompt override ignored: ' + problem);
    }
  }

  const view = (): PlannerPromptView => ({
    text: a.data.templates.planner,
    default_text: defaultText,
    is_default: !custom,
    placeholders: [...PROMPT_VAR_NAMES.planner],
  });

  return {
    get: view,
    async set(text: string): Promise<PlannerPromptView> {
      const normalized = text.replace(/\r\n/g, '\n');
      const problem = plannerPromptProblem(normalized, a.data);
      if (problem !== null) throw new PlannerPromptError(problem);
      await a.fs.mkdir(a.home + '/prompts', { recursive: true });
      await a.fs.writeFile(file + '.tmp', normalized);
      await a.fs.rename(file + '.tmp', file);
      a.data.templates.planner = normalized;
      custom = normalized !== defaultText;
      if (!custom) await a.fs.rm(file, { force: true });
      return view();
    },
    async reset(): Promise<PlannerPromptView> {
      await a.fs.rm(file, { force: true });
      a.data.templates.planner = defaultText;
      custom = false;
      return view();
    },
  };
}
