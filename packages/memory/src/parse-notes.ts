import type { MemoryNote, SessionId, TaskId } from '@orch/core/types';

// Line grammar of run memory (memory-spec.md section 1).
export const NOTE_LINE = /^- #(\d+) (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z) (s_[0-9a-hjkmnp-tv-z]{8}) (r-[0-9a-hjkmnp-tv-z]{6}\.t[1-9][0-9]*|-) :: (.+)$/;

/** Parses memory.md text into notes, in file order. Lines that do not match NOTE_LINE are ignored. Never throws. */
export function parseNotes(fileText: string): MemoryNote[] {
  const notes: MemoryNote[] = [];
  for (const line of fileText.split('\n')) {
    const m = NOTE_LINE.exec(line);
    if (m === null) continue;
    const [, seq = '', stamp = '', session = '', task = '', text = ''] = m;
    notes.push({
      seq: Number(seq),
      session_id: session as SessionId,
      task_id: task === '-' ? null : (task as TaskId),
      text,
      created_at: Date.parse(stamp),
    });
  }
  return notes;
}
