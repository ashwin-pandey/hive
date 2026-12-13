import type { EventRow, MemoryNote } from '../../api/types';
import type { AppState } from '../types';

const MAX_NOTES = 200;

/** Appends a `memory.note_added` event to the loaded memory list of its run. */
export function memoryNoteAdded(state: AppState, event: EventRow): AppState {
  const runId = event.run_id;
  if (runId === null || !Object.prototype.hasOwnProperty.call(state.memory, runId)) return state;
  const existing: MemoryNote[] = state.memory[runId] ?? [];
  const seq = event.payload.seq as number;
  const text = event.payload.text as string;
  if (existing.some((note) => note.seq === seq)) return state;
  const sorted = [
    ...existing,
    { seq, session_id: event.session_id ?? '', task_id: event.task_id, text, created_at: event.ts },
  ].sort((a, b) => a.seq - b.seq);
  const kept = sorted.length > MAX_NOTES ? sorted.slice(sorted.length - MAX_NOTES) : sorted;
  return { ...state, memory: { ...state.memory, [runId]: kept } };
}
