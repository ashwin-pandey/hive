import type { EffectCtx } from '../effect-types';

/**
 * Effect `append_memory_notes` (POST): appends the session's notes to the run memory after commit and
 * writes one `memory.note_added` event per newly appended note (seq taken from the stored notes).
 */
export function appendSessionNotes(ec: EffectCtx): void {
  const task = ec.task;
  const sessionId = ec.params.session_id;
  const notes = ec.params.notes;
  if (!task || !sessionId || !notes || notes.length === 0) return;

  const { db, memory, clock } = ec.ctx.deps;
  const runId = task.run_id;
  ec.post.push(async () => {
    const n = await memory.appendNotes(runId, sessionId, notes, task.id);
    if (n <= 0) return;
    const all = await memory.listNotes(runId);
    const added = all.slice(all.length - n);
    db.tx((t) => {
      const ts = clock.now();
      for (const note of added) {
        t.insertEvent({
          run_id: runId,
          task_id: task.id,
          session_id: sessionId,
          ts,
          kind: 'memory.note_added',
          payload: { seq: note.seq, text: note.text },
        });
      }
    });
  });
}
