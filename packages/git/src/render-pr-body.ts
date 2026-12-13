import type { RunId } from '@orch/core/types';
import type { TaskState } from '@orch/core/enums';

const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

export function renderPrBody(input: {
  runId: RunId; goal: string; ticket: string | null; base_branch: string;
  tasks: Array<{ n: number; title: string; phase: string; state: TaskState }>;
}): string {
  const tasks = [...input.tasks].sort((a, b) => a.n - b.n);
  const lines: string[] = [
    '## Summary',
    '',
    input.goal.trim(),
    '',
    `- Ticket: ${input.ticket ?? 'none'}`,
    `- Run: ${input.runId}`,
    `- Base branch: ${input.base_branch}`,
    '',
    '## Tasks',
    '',
    '| # | Task | Phase | State |',
    '| --- | --- | --- | --- |',
  ];
  for (const t of tasks) {
    const phase = t.phase === '' ? '-' : cell(t.phase);
    lines.push(`| ${t.n} | ${cell(t.title)} | ${phase} | ${t.state} |`);
  }
  lines.push(
    '',
    '## How this was built',
    '',
    `Each task was built by an agent in an isolated worktree, checked against its exit contract, reviewed by a separate QA profile, and merged into \`orch/${input.runId}/run\` after the fast test passed. Review the diff like any other pull request.`,
    '',
  );
  return lines.join('\n');
}
