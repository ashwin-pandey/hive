import type { ReactElement } from 'react';
import type { Run, Session, Task } from '../api/types';

type Kind = 'good' | 'info' | 'mute' | 'bad';
const DOT: Record<Kind, string> = { good: '#2BA84A', info: '#2A66F2', mute: '#8E8B7E', bad: '#D9522B' };

function chip(kind: Kind, text: string): ReactElement {
  return <span className={'chip c-' + kind}>{text}</span>;
}

function taskRow(t: Task, sessions: Session[]): { branch: string; note: string; status: [Kind, string]; session: [Kind, string] } {
  const open = sessions.some((s) => s.task_id === t.id && (s.state === 'starting' || s.state === 'running'));
  const branch = t.branch ?? `orch/…/t${t.n}`;
  if (t.state === 'merged') return { branch, note: t.title, status: ['good', 'Merged'], session: ['good', 'session closed'] };
  if (t.branch === null) return { branch, note: t.title, status: ['mute', 'Not created'], session: ['mute', 'no session'] };
  if (t.state === 'skipped' || t.state === 'cancelled') return { branch, note: t.title, status: ['mute', 'Abandoned'], session: ['mute', 'no session'] };
  return {
    branch,
    note: t.attempt > 0 ? `${t.title}, try ${Math.min(t.attempt + 1, 3)}` : t.title,
    status: [t.state === 'needs_you' ? 'bad' : 'info', 'Live'],
    session: open ? ['info', 'session open'] : ['mute', 'no session'],
  };
}

export function BranchesTab(props: { run: Run; tasks: Task[]; sessions: Session[] }): ReactElement {
  const { run, tasks, sessions } = props;
  const merged = tasks.filter((t) => t.state === 'merged').length;
  const allMerged = tasks.length > 0 && merged === tasks.length;
  const ordered = [...tasks].sort((a, b) => a.n - b.n);
  return (
    <div data-testid="branches-tab">
      <div className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginBottom: 8 }}>Branches in {run.repo}</h2>
        <div>
          <div className="brrow" style={{ borderTop: 0 }}>
            <i className="dot" style={{ background: DOT.mute }} />
            <span className="mono" style={{ fontSize: 12 }}>{run.base_branch}</span>
            <span className="muted">Base branch. Never touched directly.</span>
            {chip('mute', 'Base')}
          </div>
          <div className="brrow">
            <i className="dot" style={{ background: DOT.info }} />
            <span className="mono" style={{ fontSize: 12 }} data-testid="branch-run">{run.run_branch}</span>
            <span className="muted">Run branch. Pushed to origin after every verified merge.</span>
            {chip('info', `${merged} merged`)}
          </div>
          {ordered.map((t) => {
            const r = taskRow(t, sessions);
            return (
              <div className="brrow child" key={t.id} data-testid={'branch-' + t.id}>
                <i className="dot" style={{ background: DOT[r.status[0]] }} />
                <span className="mono" style={{ fontSize: 12 }}>{r.branch}</span>
                <span className="muted">{r.note}</span>
                <span>{chip(r.status[0], r.status[1])} {chip(r.session[0], r.session[1])}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="card" style={{ fontSize: 13, marginBottom: 16 }}>
        <b>Who pushes.</b> Only the app pushes, using your GitHub login. Agents can commit locally but cannot push.
        The run branch goes to origin after every verified merge, so the work is on GitHub as it lands.
        <br />
        <br />
        <b>Cleanup rule.</b> A task&apos;s sub-branch and its session are kept until the merge into{' '}
        <span className="mono">{run.run_branch}</span> succeeds and is verified. If the merge conflicts, both stay open
        and the next attempt resolves it in the same worktree.
      </div>
      <div className="row wrapf">
        {run.pr_url !== null ? (
          <a className="btn" href={run.pr_url} target="_blank" rel="noreferrer" data-testid="branches-pr">
            Open pull request to {run.base_branch}
          </a>
        ) : (
          <button type="button" className="btn" disabled data-testid="branches-pr">
            Open pull request to {run.base_branch}
          </button>
        )}
        <span className="muted" style={{ fontSize: 12.5 }}>
          {run.pr_url !== null
            ? 'The pull request is open. You review and merge it yourself.'
            : `Unlocks when all ${tasks.length} tasks are merged and the final integration check passes${
                allMerged ? ' (final check running)' : ''
              }. You review and merge the PR yourself.`}
        </span>
      </div>
    </div>
  );
}
