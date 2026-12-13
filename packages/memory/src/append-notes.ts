import { dirname } from 'node:path';
import type { MemoryOpsDeps } from '@orch/core/ports';
import type { RunId, SessionId, TaskId } from '@orch/core/types';
import { SESSION_ID_PATTERN, TASK_ID_PATTERN } from '@orch/core/enums';
import type { KeyedMutex } from './keyed-mutex';
import { parseNotes } from './parse-notes';
import { sanitizeNote } from './sanitize-note';

const HEADER = '# Run memory (append-only, one note per line, written by the orchestrator)';
const MAX_BATCH = 5;
const MAX_NOTES = 1000;

export async function appendNotes(
  deps: MemoryOpsDeps,
  mutex: KeyedMutex,
  runId: RunId,
  sessionId: SessionId,
  notes: string[],
  taskId?: TaskId | null,
): Promise<number> {
  if (!SESSION_ID_PATTERN.test(sessionId)) throw new Error('invalid_input');
  if (taskId !== undefined && taskId !== null && !TASK_ID_PATTERN.test(taskId)) {
    throw new Error('invalid_input');
  }

  const batch: string[] = [];
  for (const raw of notes.slice(0, MAX_BATCH)) {
    const clean = sanitizeNote(raw);
    if (clean !== null && !batch.includes(clean)) batch.push(clean);
  }
  if (batch.length === 0) return 0;

  return mutex.runExclusive(runId, async () => {
    const file = deps.memoryFile(runId);
    let old = '';
    try {
      old = await deps.fs.readFile(file);
    } catch {
      old = '';
    }
    const existing = parseNotes(old);
    if (existing.length >= MAX_NOTES) return 0;
    let next = existing.reduce((m, n) => Math.max(m, n.seq), 0) + 1;

    const fresh = batch.filter(
      (text) => !existing.some((n) => n.session_id === sessionId && n.text === text),
    );
    if (fresh.length === 0) return 0;

    let content = old === '' ? HEADER + '\n' : old;
    if (!content.endsWith('\n')) content += '\n';
    const stamp = new Date(deps.clock.now()).toISOString();
    const task = taskId ?? '-';
    for (const text of fresh) {
      content += `- #${next} ${stamp} ${sessionId} ${task} :: ${text}\n`;
      next += 1;
    }

    await deps.fs.mkdir(dirname(file), { recursive: true });
    await deps.fs.writeFile(file + '.tmp', content);
    await deps.fs.rename(file + '.tmp', file);
    return fresh.length;
  });
}
