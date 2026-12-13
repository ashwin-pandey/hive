import type { MemoryOps } from '@orch/core/ports';
import type { MemoryNote, SessionId, TaskId } from '@orch/core/types';

/** Recording fake of the memory port. Notes are kept in memory, in append order. */
export interface FakeMemory extends MemoryOps {
  notes: Array<{ run_id: string; session_id: string; task_id: string | null; text: string }>;
}

const SLICE_SIZE = 20;

export function createFakeMemory(): FakeMemory {
  const notes: FakeMemory['notes'] = [];

  return {
    notes,
    sanitizeNote(raw) {
      const text = raw.trim();
      return text === '' ? null : text;
    },
    async appendNotes(runId, sessionId, texts, taskId = null) {
      let appended = 0;
      for (const text of texts) {
        const stored = notes.some((n) => n.run_id === runId && n.session_id === sessionId && n.text === text);
        if (stored) continue;
        notes.push({ run_id: runId, session_id: sessionId, task_id: taskId, text });
        appended++;
      }
      return appended;
    },
    async readSlice(runId) {
      const mine = notes.filter((n) => n.run_id === runId).slice(-SLICE_SIZE);
      if (mine.length === 0) return '(none)';
      return mine.map((n) => `- [${n.session_id}] ${n.text}`).join('\n');
    },
    async listNotes(runId) {
      const mine = notes.filter((n) => n.run_id === runId);
      const out: MemoryNote[] = mine.map((n, i) => ({
        seq: i + 1,
        session_id: n.session_id as SessionId,
        task_id: n.task_id as TaskId | null,
        text: n.text,
        created_at: 0,
      }));
      return out;
    },
  };
}
