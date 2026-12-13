import type { ReactElement } from 'react';
import type { Task } from '../api/types';
import { StatusBadge } from './status-badge';
import { taskBadge } from '../lib/task-badge';
import { waitChipText } from '../lib/wait-chip-text';
import { depsLabel } from '../lib/deps-label';

export function TaskTable(props: { tasks: Task[]; selectedId: string | null; onSelect: (taskId: string) => void }): ReactElement {
  return (
    <table className="table" data-testid="task-table">
      <thead>
        <tr>
          <th>Task</th>
          <th>#</th>
          <th>Phase</th>
          <th>State</th>
          <th>Wait</th>
          <th>Attempts</th>
          <th>Depends on</th>
        </tr>
      </thead>
      <tbody>
        {props.tasks.map((task) => (
          <tr
            key={task.id}
            data-testid={'task-row-' + task.id}
            aria-selected={task.id === props.selectedId ? 'true' : 'false'}
          >
            <td>
              <button
                type="button"
                className="btn btn-secondary"
                data-testid={'task-select-' + task.id}
                onClick={() => props.onSelect(task.id)}
              >
                {task.title}
              </button>
            </td>
            <td>t{task.n}</td>
            <td>{task.phase}</td>
            <td>
              <span data-testid={'task-state-' + task.id}>
                <StatusBadge {...taskBadge(task.state)} />
              </span>
            </td>
            <td>
              {task.wait_reason !== null ? (
                <span className="chip" data-testid={'task-wait-' + task.id}>
                  {waitChipText(task.wait_reason)}
                </span>
              ) : null}
            </td>
            <td>
              <span data-testid={'task-attempt-' + task.id}>{task.attempt} of 3 attempts</span>
            </td>
            <td>{depsLabel(task)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
