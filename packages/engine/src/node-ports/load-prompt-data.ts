import type { Fs } from '@orch/core/ports';
import type { PromptData } from '@orch/core/prompts/render-prompt';
import { parsePlaceholderTable } from '@orch/core/prompts/parse-placeholder-table';

export interface PromptAssets {
  data: PromptData;
  universalDefault: string;
}

const TEMPLATE_FILES: ReadonlyArray<readonly [kind: keyof PromptData['templates'], file: string]> = [
  ['planner', 'planner.md'],
  ['plan_review', 'plan-review.md'],
  ['plan_revise', 'plan-revise.md'],
  ['builder', 'builder.md'],
  ['qa', 'qa.md'],
];

/**
 * Reads the prompt templates, the placeholder table and the universal default from disk.
 * Files are read in a fixed order so the first missing one is the one reported.
 */
export async function loadPromptData(a: {
  fs: Fs;
  promptsDir: string;
  specPath: string;
}): Promise<PromptAssets> {
  const read = async (file: string, path: string): Promise<string> => {
    try {
      return await a.fs.readFile(path);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`cannot read prompt file ${file}: ${message}`);
    }
  };

  const templates = {} as PromptData['templates'];
  for (const [kind, file] of TEMPLATE_FILES) {
    templates[kind] = await read(file, a.promptsDir + '/' + file);
  }

  const universalDefault = await read('universal-default.md', a.promptsDir + '/universal-default.md');

  const specText = await read(a.specPath.split('/').pop() ?? a.specPath, a.specPath);
  const table = parsePlaceholderTable(specText);

  return { data: { templates, table }, universalDefault };
}
