import type { ReactElement } from 'react';
import type { Task } from '../api/types';
import { BOARD_COLUMNS, boardColumn } from '../lib/task-gates';

export function TaskBoard(props: { tasks: Task[]; selectedId: string | null; onSelect: (id: string) => void }): ReactElement {
  return (
    <div className="board" data-testid="task-board">
      {BOARD_COLUMNS.map((col) => {
        const list = props.tasks.filter((t) => boardColumn(t) === col.name);
        return (
          <div className="col" key={col.name} data-testid={'board-col-' + col.name.toLowerCase().replace(/\s+/g, '-')}>
            <h4>
              <span className={'chip c-' + chipKind(col.tone)}>{col.name}</span>
              <b>{list.length}</b>
            </h4>
            {list.length === 0 ? (
              <div className="muted" style={{ fontSize: 12 }}>Empty</div>
            ) : (
              list.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="tk"
                  style={{ ['--c' as string]: col.color }}
                  aria-current={t.id === props.selectedId ? 'true' : undefined}
                  data-testid={'board-task-' + t.id}
                  onClick={() => props.onSelect(t.id)}
                >
                  <div className="id">t{t.n} · try {Math.min(t.attempt + 1, 3)}/3</div>
                  {t.title}
                </button>
              ))
            )}
          </div>
        );
      })}
    </div>
  );
}

function chipKind(tone: string): string {
  return tone === 'blue' ? 'info' : tone === 'rust' ? 'bad' : tone === 'sun' ? 'warn' : tone === 'leaf' ? 'good' : 'mute';
}
