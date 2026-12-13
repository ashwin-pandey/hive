import type { ReactElement } from 'react';
import type { PlanBody } from '../api/types';

export function PlanTaskList(props: { body: PlanBody }): ReactElement {
  const tasks = [...props.body.tasks].sort((a, b) => a.n - b.n);
  return (
    <ul className="stack" data-testid="plan-tasks">
      {tasks.map((t) => {
        const deps = [...t.deps].sort((a, b) => a - b);
        const depText = deps.length === 0 ? '-' : 'after ' + deps.map((d) => `t${d}`).join(', ');
        return (
          <li key={t.n} className="card" data-testid={'plan-task-' + t.n}>
            <div>{`t${t.n} ${t.title}`}</div>
            <div>{t.phase}</div>
            <div>{`Depends on: ${depText}`}</div>
            <span className="mono">{t.contract.scope.allow.join(', ')}</span>
          </li>
        );
      })}
    </ul>
  );
}
