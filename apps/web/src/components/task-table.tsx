import type { ReactElement } from 'react';
import { Loader } from './loader';
import type { Session, Task } from '../api/types';
import { StatusBadge } from './status-badge';
import { taskBadge } from '../lib/task-badge';
import { waitChipText } from '../lib/wait-chip-text';
import { depsLabel } from '../lib/deps-label';
import { GATE_COLOR, GATE_NAMES, GATE_WORD, taskGates } from '../lib/task-gates';

const RUNNING_GATES: Record<string, string | undefined> = { building: 'Building', checking: 'Checking', qa: 'QA running', merging: 'Merging' };

export function TaskTable(props: {
  tasks: Task[];
  selectedId: string | null;
  onSelect: (taskId: string) => void;
  sessions?: Session[];
}): ReactElement {
  const sessions = props.sessions ?? [];
  return (
    <div role="table" aria-label="Tasks" data-testid="task-table">
      <div className="trow-head" role="row">
        <span role="columnheader">Task</span>
        <span role="columnheader">Wait</span>
        {GATE_NAMES.map((g) => (
          <span key={g} role="columnheader">{g}</span>
        ))}
        <span role="columnheader">Try</span>
        <span role="columnheader">Status</span>
      </div>
      {props.tasks.map((task) => {
        const gates = taskGates(task, sessions);
        return (
          <div
            key={task.id}
            className="trow"
            role="row"
            data-testid={'task-row-' + task.id}
            aria-selected={task.id === props.selectedId ? 'true' : 'false'}
          >
            <span className="tt" role="cell">
              <span className="mono muted" style={{ fontSize: 11 }}>t{task.n}</span>{' '}
              <button
                type="button"
                className="name"
                data-testid={'task-select-' + task.id}
                onClick={() => props.onSelect(task.id)}
              >
                {task.title}
              </button>
              <br />
              <span className="muted" style={{ fontSize: 12 }}>
                {task.phase !== '' ? task.phase + ' · ' : ''}
                {depsLabel(task)}
              </span>
            </span>
            <span role="cell">
              {task.wait_reason !== null ? (
                <span className="chip" data-testid={'task-wait-' + task.id}>
                  {waitChipText(task.wait_reason)}
                </span>
              ) : null}
            </span>
            {gates.map((gate, i) => (
              <span key={GATE_NAMES[i]} role="cell">
                <span className="g" style={{ background: GATE_COLOR[gate] }} aria-hidden="true" />
                <span className="sr-only">{GATE_NAMES[i]} {GATE_WORD[gate]}</span>
              </span>
            ))}
            <span className="mono" role="cell" data-testid={'task-attempt-' + task.id}>
              {task.attempt} of 3 attempts
            </span>
            <span role="cell" data-testid={'task-state-' + task.id}>
              <StatusBadge {...taskBadge(task.state)} />
              <Loader active={RUNNING_GATES[task.state] !== undefined} size={20} label={RUNNING_GATES[task.state] ?? 'Working'} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
