import { dirname } from 'node:path';
import type { ResultFile, RunId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

const RESULT_NAME = /^t(\d+)-a(\d+)\.json$/;

/**
 * Returns the builder result saved for the highest attempt of task number `n` in `runId`,
 * or null when no such file exists or the newest file is not valid JSON.
 * The parsed value is not validated: the engine validated it before saving.
 */
export async function readLatestResult(ctx: EngineCtx, runId: RunId, n: number): Promise<ResultFile | null> {
  const { fs, paths } = ctx.deps;
  const dir = dirname(paths.resultFile(runId, n, 0));

  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch {
    return null;
  }

  let best: { name: string; attempt: number } | null = null;
  for (const name of names) {
    const m = RESULT_NAME.exec(name);
    if (!m || m[1] !== String(n)) continue;
    const attempt = Number(m[2]);
    if (best === null || attempt > best.attempt) best = { name, attempt };
  }
  if (best === null) return null;

  let text: string;
  try {
    text = await fs.readFile(`${dir}/${best.name}`);
  } catch {
    return null;
  }

  try {
    return JSON.parse(text) as ResultFile;
  } catch {
    return null;
  }
}
