import type { MemoryOps, MemoryOpsDeps } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import { appendNotes as appendNotesWith } from './append-notes';
import { createKeyedMutex } from './keyed-mutex';
import { parseNotes } from './parse-notes';
import { readSliceText } from './read-slice';
import { sanitizeNote } from './sanitize-note';

export function createMemoryOps(deps: MemoryOpsDeps): MemoryOps {
  const mutex = createKeyedMutex();

  async function load(runId: RunId): Promise<string> {
    try {
      return await deps.fs.readFile(deps.memoryFile(runId));
    } catch {
      return '';
    }
  }

  return {
    sanitizeNote,
    appendNotes: (runId, sessionId, notes, taskId) =>
      appendNotesWith(deps, mutex, runId, sessionId, notes, taskId),
    readSlice: async (runId) => readSliceText(await load(runId), await deps.getLastN()),
    listNotes: async (runId) => parseNotes(await load(runId)),
  };
}
