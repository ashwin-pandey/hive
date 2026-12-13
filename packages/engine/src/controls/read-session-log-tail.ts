import type { SessionId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';

const MAX_TAIL_CHARS = 65536;

/**
 * Last `tailLines` lines of the session log (session.log_path), at most 65536 characters.
 * Returns '' when the session is unknown, has no log_path, or the file cannot be read.
 */
export async function readSessionLogTail(ctx: EngineCtx, sessionId: SessionId, tailLines: number): Promise<string> {
  const session = ctx.deps.db.read.getSession(sessionId);
  if (session === null || session.log_path === null) return '';

  let text: string;
  try {
    text = await ctx.deps.fs.readFile(session.log_path);
  } catch {
    return '';
  }

  const body = text.endsWith('\n') ? text.slice(0, -1) : text;
  const lines = body.split('\n');
  const tail = lines.slice(Math.max(0, lines.length - tailLines)).join('\n');
  return tail.length > MAX_TAIL_CHARS ? tail.slice(tail.length - MAX_TAIL_CHARS) : tail;
}
