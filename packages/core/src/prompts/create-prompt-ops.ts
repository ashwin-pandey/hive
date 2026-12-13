import type { PromptOps, PromptKind } from '../ports';
import { renderPrompt as render, type PromptData } from './render-prompt';

/**
 * Returns the PromptOps whose renderPrompt fills templates from `data` (the template texts and
 * placeholder table the caller built at startup). Holds no state and reads no file.
 */
export function createPromptOps(data: PromptData): PromptOps {
  return {
    renderPrompt(kind: PromptKind, vars: Record<string, string>): { system: string; user: string } {
      return render(kind, vars, data);
    },
  };
}
