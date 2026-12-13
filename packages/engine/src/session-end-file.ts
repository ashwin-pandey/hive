import type { Denial } from '@orch/core/ports';
import type { AccountId, EpochMs, RunId, SessionId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { readJsonFile } from './read-json-file';

/** Details of a finished session that are not kept in the database. Persisted as <session log>.end.json. */
export interface SessionEnd {
  stderr_tail: string;
  result_text: string | null;
  denials: Denial[];
  limit: { resets_at: EpochMs; account_id: AccountId } | null;
  subtype: string | null;
  max_turns: number;
  file_state: 'valid' | 'missing' | 'invalid';
  file_errors: string[];
  planner_json: unknown | null;
}

export const DEFAULT_SESSION_END: SessionEnd = {
  stderr_tail: '',
  result_text: null,
  denials: [],
  limit: null,
  subtype: null,
  max_turns: 0,
  file_state: 'missing',
  file_errors: [],
  planner_json: null,
};

function defaultSessionEnd(): SessionEnd {
  return { ...DEFAULT_SESSION_END, denials: [], file_errors: [] };
}

function endPath(ctx: EngineCtx, runId: RunId, sessionId: SessionId): string {
  return ctx.deps.paths.sessionLog(runId, sessionId).replace(/\.jsonl$/, '.end.json');
}

export async function writeSessionEnd(ctx: EngineCtx, runId: RunId, sessionId: SessionId, end: SessionEnd): Promise<void> {
  const path = endPath(ctx, runId, sessionId);
  const { fs } = ctx.deps;
  const dir = path.slice(0, path.lastIndexOf('/'));
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path, JSON.stringify(end));
}

export async function readSessionEnd(ctx: EngineCtx, runId: RunId, sessionId: SessionId): Promise<SessionEnd> {
  const parsed = await readJsonFile(ctx.deps.fs, endPath(ctx, runId, sessionId));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return defaultSessionEnd();
  return { ...defaultSessionEnd(), ...(parsed as Partial<SessionEnd>) };
}
