import type { FileState, RunFinish } from '@orch/core/ports';
import { RESULT_FILE, VERDICT_FILE } from '@orch/core/ports';
import type { QaVerdict, ResultFile } from '@orch/core/types';
import { extractFencedJson } from '@orch/core/prompts/extract-fenced-json';
import type { EngineCtx, SessionHandle } from './engine-state';
import { validateResultFile } from './validate-result-file';
import { validateVerdictFile } from './validate-verdict-file';
import { validatePlanBody } from './validate-plan-body';
import { validateReviewJson } from './validate-review-json';

export interface SessionFiles {
  file: FileState;
  result: ResultFile | null;
  verdict: QaVerdict | null;
  planner_json: unknown | null;
  errors: string[];
}

/** Text of a file in the work directory, or null when it cannot be read. */
async function readText(ctx: EngineCtx, path: string): Promise<string | null> {
  try {
    return await ctx.deps.fs.readFile(path);
  } catch {
    return null;
  }
}

const MISSING: SessionFiles = {
  file: { state: 'missing', result_status: null, verdict: null },
  result: null,
  verdict: null,
  planner_json: null,
  errors: [],
};

async function readBuilder(ctx: EngineCtx, h: SessionHandle, workdir: string): Promise<SessionFiles> {
  const text = await readText(ctx, `${workdir}/${RESULT_FILE}`);
  if (text === null) return MISSING;

  const v = validateResultFile(text);
  if (!v.ok) {
    return {
      file: { state: 'invalid', result_status: null, verdict: null },
      result: null,
      verdict: null,
      planner_json: null,
      errors: v.errors,
    };
  }

  // Keep the original text of every valid builder result (blocked and needs_input included).
  if (h.task !== null) {
    const dest = ctx.deps.paths.resultFile(h.run.id, h.task.n, h.session.attempt);
    await ctx.deps.fs.mkdir(`${ctx.deps.paths.runDir(h.run.id)}/results`, { recursive: true });
    await ctx.deps.fs.writeFile(dest, text);
  }

  return {
    file: { state: 'valid', result_status: v.value.status, verdict: null },
    result: v.value,
    verdict: null,
    planner_json: null,
    errors: [],
  };
}

async function readQa(ctx: EngineCtx, workdir: string): Promise<SessionFiles> {
  const text = await readText(ctx, `${workdir}/${VERDICT_FILE}`);
  if (text === null) return MISSING;

  const v = validateVerdictFile(text);
  if (!v.ok) {
    return {
      file: { state: 'invalid', result_status: null, verdict: null },
      result: null,
      verdict: null,
      planner_json: null,
      errors: v.errors,
    };
  }
  return {
    file: { state: 'valid', result_status: null, verdict: v.value.verdict },
    result: null,
    verdict: v.value,
    planner_json: null,
    errors: [],
  };
}

/** Planner-role sessions answer with the last fenced json block of their final text. */
function readPlanner(h: SessionHandle, finish: RunFinish): SessionFiles {
  const text = finish.summary.final_text;
  if (text === null) return MISSING;

  const json = extractFencedJson(text);
  if (json === null) {
    return {
      file: { state: 'invalid', result_status: null, verdict: null },
      result: null,
      verdict: null,
      planner_json: null,
      errors: ['no fenced json block'],
    };
  }

  const kind = h.kind ?? 'planner';
  const v = kind === 'plan_review' ? validateReviewJson(json) : validatePlanBody(json);
  if (!v.ok) {
    return {
      file: { state: 'invalid', result_status: null, verdict: null },
      result: null,
      verdict: null,
      planner_json: json,
      errors: v.errors,
    };
  }
  return {
    file: { state: 'valid', result_status: null, verdict: null },
    result: null,
    verdict: null,
    planner_json: json,
    errors: [],
  };
}

/** Reads and validates the output of a finished session by its role. */
export async function readSessionFiles(
  ctx: EngineCtx,
  h: SessionHandle,
  workdir: string,
  finish: RunFinish,
): Promise<SessionFiles> {
  const role = h.session.role;
  if (role === 'planner') return readPlanner(h, finish);
  if (role === 'qa') return readQa(ctx, workdir);
  return readBuilder(ctx, h, workdir);
}
