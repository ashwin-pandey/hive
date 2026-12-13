import { describe, expect, it } from 'vitest';
import { renderPrBody } from '../src/render-pr-body';

const TAIL = [
  '## How this was built',
  '',
  'Each task was built by an agent in an isolated worktree, checked against its exit contract, reviewed by a separate QA profile, and merged into `orch/r-4kx9m2/run` after the fast test passed. Review the diff like any other pull request.',
  '',
];

describe('renderPrBody', () => {
  it('renders the golden body, sorts tasks by n, escapes pipes, flattens newlines, prints - for empty phase', () => {
    const body = renderPrBody({
      runId: 'r-4kx9m2', goal: '  Add health endpoint\nwith tests  \n', ticket: 'ITT-123', base_branch: 'main',
      tasks: [
        { n: 2, title: 'Wire a|b\nroute', phase: '', state: 'blocked' },
        { n: 1, title: 'Add handler', phase: 'API', state: 'merged' },
      ],
    });
    const expected = [
      '## Summary', '', 'Add health endpoint\nwith tests', '',
      '- Ticket: ITT-123', '- Run: r-4kx9m2', '- Base branch: main', '',
      '## Tasks', '',
      '| # | Task | Phase | State |', '| --- | --- | --- | --- |',
      '| 1 | Add handler | API | merged |',
      '| 2 | Wire a\\|b route | - | blocked |', '',
      ...TAIL,
    ].join('\n');
    expect(body).toBe(expected);
    expect(body.endsWith('\n')).toBe(true);
  });
  it('prints "none" when there is no ticket', () => {
    const body = renderPrBody({ runId: 'r-4kx9m2', goal: 'G', ticket: null, base_branch: 'develop', tasks: [] });
    expect(body).toContain('- Ticket: none\n- Run: r-4kx9m2\n- Base branch: develop\n');
  });
  it('with no tasks the table has only its two header lines', () => {
    const body = renderPrBody({ runId: 'r-4kx9m2', goal: 'G', ticket: null, base_branch: 'main', tasks: [] });
    expect(body).toContain('| --- | --- | --- | --- |\n\n## How this was built');
  });
  it('never contains attribution or trailer lines', () => {
    const body = renderPrBody({ runId: 'r-4kx9m2', goal: 'G', ticket: null, base_branch: 'main', tasks: [] });
    expect(body).not.toMatch(/Co-Authored-By|Generated with/i);
  });
});
