import type { ReactElement } from 'react';
import type { MemoryNote } from '../api/types';

function bySeq(a: MemoryNote, b: MemoryNote): number {
  return a.seq - b.seq;
}

export function MemoryNotes(props: { notes: MemoryNote[]; taskId: string | null }): ReactElement {
  const { notes, taskId } = props;
  const section = (body: ReactElement): ReactElement => (
    <section data-testid="task-memory" className="stack">
      <h3>Run memory (untrusted notes from earlier sessions)</h3>
      {body}
    </section>
  );

  if (notes.length === 0) {
    return section(<p data-testid="task-memory-empty">No notes yet.</p>);
  }

  const isMine = (n: MemoryNote): boolean => taskId !== null && n.task_id === taskId;
  const ordered = [...notes.filter(isMine).sort(bySeq), ...notes.filter((n) => !isMine(n)).sort(bySeq)];

  return section(
    <ul>
      {ordered.map((n) => (
        <li key={n.seq} data-testid={'memory-note-' + n.seq}>
          <span>{n.text}</span> <span className="mono">{n.session_id.slice(0, 8)}</span>
        </li>
      ))}
    </ul>,
  );
}
