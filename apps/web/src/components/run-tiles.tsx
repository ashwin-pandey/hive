import type { ReactElement } from 'react';
import type { Account, Run, Task } from '../api/types';
import { percent } from '../lib/format';
import { isOpenSession } from '../lib/capacity';
import type { Session } from '../api/types';

export function RunTiles(props: { run: Run; tasks: Task[]; sessions: Session[]; accounts: Account[] }): ReactElement {
  const { run, tasks, sessions, accounts } = props;
  const merged = tasks.filter((t) => t.state === 'merged').length;
  const inQa = tasks.filter((t) => t.state === 'qa').length;
  const building = tasks.filter((t) => t.state === 'building' || t.state === 'checking').length;
  const open = sessions.filter(isOpenSession).length;
  const tries = tasks.reduce((sum, t) => sum + t.attempt, 0);
  let busiest: Account | null = null;
  for (const a of accounts) {
    if (a.five_hour_utilization === null) continue;
    if (busiest === null || a.five_hour_utilization > (busiest.five_hour_utilization ?? 0)) busiest = a;
  }
  const tiles: Array<[string, string, string]> = [
    ['Tasks merged', `${merged}/${tasks.length}`, `${inQa} in QA · ${building} building`],
    [
      'Sessions open',
      String(open),
      run.session_budget === null ? 'Each closes after merge' : `${run.sessions_used} of ${run.session_budget} budget used`,
    ],
    ['Rework tries used', String(tries), 'Cap is 3 per task'],
    [
      'Busiest window',
      busiest !== null && busiest.five_hour_utilization !== null ? percent(busiest.five_hour_utilization) + '%' : 'n/a',
      busiest !== null ? busiest.label : 'Usage unknown',
    ],
  ];
  return (
    <div className="tiles" data-testid="run-tiles">
      {tiles.map(([k, v, d]) => (
        <div className="card tile" key={k}>
          <div className="k">{k}</div>
          <div className="v">{v}</div>
          <div className="d">{d}</div>
        </div>
      ))}
    </div>
  );
}
