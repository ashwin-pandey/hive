// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanHeader } from '../../src/components/plan-header';
import { PlanTaskList } from '../../src/components/plan-task-list';
import { fixtureBody } from '../helpers/fixtures';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const run = stateFromFixture('plan-review').runs['r-4kx9m2']!;
const detail = fixtureBody('plan-review', 'getPlan');

describe('PlanHeader', () => {
  it('shows the goal and a version select with the displayed version selected', () => {
    render(<PlanHeader run={run} detail={detail} onSelectVersion={() => undefined} />);
    expect(screen.getByTestId('plan-header')).toBeTruthy();
    expect(screen.getByTestId('plan-goal').textContent).toBe('Add pagination to the tickets endpoint');
    const sel = screen.getByTestId('plan-version-select') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.value)).toEqual(['1', '2']);
    expect(sel.value).toBe('2');
    expect(sel.options[0]?.textContent).toBe('Version 1');
    expect(screen.getByLabelText('Plan version')).toBe(sel);
  });
  it('marks an approved version in its option text', () => {
    const d = { ...detail, versions: [{ ...detail.versions[0], approved_at: '2026-12-13T09:05:00.000Z' }, detail.versions[1]] };
    render(<PlanHeader run={run} detail={d} onSelectVersion={() => undefined} />);
    expect((screen.getByTestId('plan-version-select') as HTMLSelectElement).options[0]?.textContent).toBe('Version 1 (approved)');
  });
  it('reports the chosen version as a number', () => {
    const onSelectVersion = vi.fn();
    render(<PlanHeader run={run} detail={detail} onSelectVersion={onSelectVersion} />);
    fireEvent.change(screen.getByTestId('plan-version-select'), { target: { value: '1' } });
    expect(onSelectVersion).toHaveBeenCalledWith(1);
  });
});

describe('PlanTaskList', () => {
  it('renders a row per plan task with title, phase, deps and scope globs', () => {
    render(<PlanTaskList body={detail.plan.body} />);
    expect(screen.getByTestId('plan-tasks')).toBeTruthy();
    const r1 = screen.getByTestId('plan-task-1');
    expect(r1.textContent).toContain('t1 Task 1');
    expect(r1.textContent).toContain('Backend');
    expect(r1.textContent).toContain('src/t1/**');
    const r2 = screen.getByTestId('plan-task-2');
    expect(r2.textContent).toContain('after t1');
    expect(r2.textContent).toContain('src/t2/**');
  });
  it('shows no dependencies as a dash', () => {
    render(<PlanTaskList body={detail.plan.body} />);
    expect(screen.getByTestId('plan-task-1').textContent).toContain('Depends on: -');
  });
  it('sorts by task number and joins several globs', () => {
    const t = detail.plan.body.tasks;
    const body = { tasks: [{ ...t[1], n: 3, deps: [1, 2], contract: { ...t[1].contract, scope: { allow: ['a/**', 'b/**'], deny: [] } } }, t[0]] };
    render(<PlanTaskList body={body} />);
    const rows = [...screen.getByTestId('plan-tasks').querySelectorAll('[data-testid^="plan-task-"]')].map((e) => e.getAttribute('data-testid'));
    expect(rows).toEqual(['plan-task-1', 'plan-task-3']);
    expect(screen.getByTestId('plan-task-3').textContent).toContain('after t1, t2');
    expect(screen.getByTestId('plan-task-3').textContent).toContain('a/**, b/**');
  });
  it('renders an empty list for no tasks', () => {
    render(<PlanTaskList body={{ tasks: [] }} />);
    expect(screen.getByTestId('plan-tasks').querySelectorAll('[data-testid^="plan-task-"]')).toHaveLength(0);
  });
});
