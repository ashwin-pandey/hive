// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanHeader } from '../../src/components/plan-header';
import { PlanOverview, criticalPath, firstSentence, wavesOf } from '../../src/components/plan-overview';
import { fixtureBody } from '../helpers/fixtures';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const run = stateFromFixture('plan-review').runs['r-4kx9m2']!;
const detail = fixtureBody('plan-review', 'getPlan');

describe('PlanHeader', () => {
  it('shows the reminder, a version switch with the displayed version pressed, and Approve', () => {
    render(<PlanHeader detail={detail} onSelectVersion={() => undefined} approve={{ enabled: true, busy: false, onApprove: () => undefined }} />);
    expect(screen.getByTestId('plan-header').textContent).toContain('Nothing is built until you approve');
    expect(screen.getByTestId('plan-version-1').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('plan-version-2').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('plan-version-2').textContent).toBe('v2 · latest');
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(false);
  });
  it('marks an approved version', () => {
    const d = { ...detail, versions: [{ ...detail.versions[0], approved_at: '2026-12-13T09:05:00.000Z' }, detail.versions[1]] };
    render(<PlanHeader detail={d} onSelectVersion={() => undefined} />);
    expect(screen.getByTestId('plan-version-1').textContent).toBe('v1 · approved');
    expect(screen.queryByTestId('plan-approve')).toBeNull();
  });
  it('reports the chosen version as a number and disables Approve when asked', () => {
    const onSelectVersion = vi.fn();
    render(<PlanHeader detail={detail} onSelectVersion={onSelectVersion} approve={{ enabled: false, busy: false, onApprove: () => undefined }} />);
    fireEvent.click(screen.getByTestId('plan-version-1'));
    expect(onSelectVersion).toHaveBeenCalledWith(1);
    expect((screen.getByTestId('plan-approve') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('PlanOverview', () => {
  it('shows the goal, phases, waves and a row per task with its checks and scope', () => {
    render(<PlanOverview run={run} body={detail.plan.body} />);
    expect(screen.getByTestId('plan-sections').textContent).toContain('Add pagination to the tickets endpoint');
    expect(screen.getByTestId('plan-phases').textContent).toContain('Phase 1 · Backend');
    expect(screen.getByTestId('plan-waves').textContent).toContain('Wave 1');
    const r1 = screen.getByTestId('plan-task-1');
    expect(r1.textContent).toContain('T1');
    expect(r1.textContent).toContain('Task 1');
    expect(r1.textContent).toContain('src/t1/**');
    expect(screen.getByTestId('plan-task-desc-1').textContent).toBe(detail.plan.body.tasks[0]!.description);
    expect(screen.getByTestId('plan-phase-0').textContent).toContain('Task 1');
    expect(screen.getByTestId('plan-waves').textContent).toContain('needs T1');
  });
  it('lists tasks in number order and handles an empty plan', () => {
    const t = detail.plan.body.tasks;
    render(<PlanOverview run={run} body={{ tasks: [{ ...t[1], n: 3, deps: [1, 2] }, t[0]] }} />);
    const rows = [...screen.getByTestId('plan-tasks').querySelectorAll('[data-testid^="plan-task-"]')].map((e) => e.getAttribute('data-testid')).filter((id) => /^plan-task-\d+$/.test(id ?? ''));
    expect(rows).toEqual(['plan-task-1', 'plan-task-3']);
    cleanup();
    render(<PlanOverview run={run} body={{ tasks: [] }} />);
    expect(screen.getByTestId('plan-tasks').querySelectorAll('details')).toHaveLength(0);
  });
  it('computes waves and the critical path', () => {
    const mk = (n: number, deps: number[]) => ({ n, title: 't' + n, phase: 'p', description: '', deps, owns_shared: [], contract: detail.plan.body.tasks[0]!.contract });
    const tasks = [mk(1, []), mk(2, []), mk(3, [1]), mk(4, [1]), mk(5, []), mk(6, [3, 5])];
    expect([...wavesOf(tasks).entries()].sort()).toEqual([[1, 0], [2, 0], [3, 1], [4, 1], [5, 0], [6, 2]]);
    expect(criticalPath(tasks)).toEqual([1, 3, 6]);
  });
});

describe('plan overview details', () => {
  it('shows each task\'s instructions, files and checks, and a toggle that collapses and expands every task', () => {
    render(<PlanOverview run={run} body={detail.plan.body} />);
    const first = screen.getByTestId('plan-task-1') as HTMLDetailsElement;
    expect(first.open).toBe(true);
    expect(first.textContent).toContain('What it does');
    expect(first.textContent).toContain('Files it may change');
    expect(first.textContent).toContain('Done when these pass');
    fireEvent.click(screen.getByTestId('plan-tasks-toggle'));
    expect((screen.getByTestId('plan-task-1') as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByTestId('plan-tasks-toggle').textContent).toBe('Expand all');
  });
  it('firstSentence takes the first sentence and clips a long one', () => {
    expect(firstSentence('Create src/a.js. Then do more.')).toBe('Create src/a.js.');
    expect(firstSentence('x'.repeat(400)).length).toBe(170);
  });
});
