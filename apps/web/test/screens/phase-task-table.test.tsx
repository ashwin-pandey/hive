// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhaseTabs } from '../../src/components/phase-tabs';
import { TaskTable } from '../../src/components/task-table';
import { phasesOf } from '../../src/lib/phases-of';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const tasksOf = (name: 'running' | 'needs-you' | 'limit-banner') => Object.values(stateFromFixture(name).tasks).sort((a, b) => a.n - b.n);

describe('PhaseTabs', () => {
  const phases = phasesOf(tasksOf('running'));
  it('renders a tablist with an All tab and one tab per phase, with counts', () => {
    render(<PhaseTabs phases={phases} active="all" onSelect={() => undefined} />);
    expect(screen.getByTestId('phase-tabs').getAttribute('role')).toBe('tablist');
    expect(screen.getByTestId('phase-tab-all').textContent).toBe('All (4)');
    expect(screen.getByTestId('phase-tab-backend').textContent).toBe('Backend (2)');
    expect(screen.getByTestId('phase-tab-docs').textContent).toBe('Docs (1)');
    expect(screen.getByTestId('phase-tab-tests').textContent).toBe('Tests (1)');
  });
  it('marks only the active tab as selected', () => {
    render(<PhaseTabs phases={phases} active="docs" onSelect={() => undefined} />);
    expect(screen.getByTestId('phase-tab-docs').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('phase-tab-all').getAttribute('aria-selected')).toBe('false');
    expect(screen.getByTestId('phase-tab-all').getAttribute('role')).toBe('tab');
  });
  it('reports the slug of a clicked tab', async () => {
    const onSelect = vi.fn();
    render(<PhaseTabs phases={phases} active="all" onSelect={onSelect} />);
    await userEvent.click(screen.getByTestId('phase-tab-tests'));
    expect(onSelect).toHaveBeenCalledWith('tests');
    await userEvent.click(screen.getByTestId('phase-tab-all'));
    expect(onSelect).toHaveBeenLastCalledWith('all');
  });
  it('shows the Other tab for empty phases', () => {
    render(<PhaseTabs phases={[{ slug: 'other', label: 'Other', count: 2 }]} active="all" onSelect={() => undefined} />);
    expect(screen.getByTestId('phase-tab-other').textContent).toBe('Other (2)');
    expect(screen.getByTestId('phase-tab-all').textContent).toBe('All (2)');
  });
});

describe('TaskTable', () => {
  it('renders a row per task with title button, number, phase, state and attempts', () => {
    render(<TaskTable tasks={tasksOf('running')} selectedId={null} onSelect={() => undefined} />);
    expect(screen.getByTestId('task-table').getAttribute('role')).toBe('table');
    expect(screen.getByTestId('task-select-r-4kx9m2.t2').textContent).toBe('Paginate the query');
    expect(screen.getByTestId('task-select-r-4kx9m2.t2').tagName).toBe('BUTTON');
    expect(screen.getByTestId('task-row-r-4kx9m2.t2').textContent).toContain('t2');
    expect(screen.getByTestId('task-row-r-4kx9m2.t2').textContent).toContain('Backend');
    expect(screen.getByTestId('task-state-r-4kx9m2.t2').textContent).toBe('Building');
    expect(screen.getByTestId('task-attempt-r-4kx9m2.t2').textContent).toBe('1 of 3 attempts');
    expect(screen.getByTestId('task-row-r-4kx9m2.t3').textContent).toContain('after t2');
  });
  it('marks the selected row', () => {
    render(<TaskTable tasks={tasksOf('running')} selectedId="r-4kx9m2.t2" onSelect={() => undefined} />);
    expect(screen.getByTestId('task-row-r-4kx9m2.t2').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('task-row-r-4kx9m2.t1').getAttribute('aria-selected')).not.toBe('true');
  });
  it('reports the task id when the title button is clicked', async () => {
    const onSelect = vi.fn();
    render(<TaskTable tasks={tasksOf('running')} selectedId={null} onSelect={onSelect} />);
    await userEvent.click(screen.getByTestId('task-select-r-4kx9m2.t4'));
    expect(onSelect).toHaveBeenCalledWith('r-4kx9m2.t4');
  });
  it('shows a wait chip only for tasks with a wait reason', () => {
    render(<TaskTable tasks={tasksOf('limit-banner')} selectedId={null} onSelect={() => undefined} />);
    expect(screen.getByTestId('task-wait-r-4kx9m2.t2').textContent).toBe('Waiting for usage limit reset');
    expect(screen.queryByTestId('task-wait-r-4kx9m2.t1')).toBeNull();
  });
  it('shows needs you state and 3 of 3 attempts', () => {
    render(<TaskTable tasks={tasksOf('needs-you')} selectedId={null} onSelect={() => undefined} />);
    expect(screen.getByTestId('task-state-r-4kx9m2.t2').textContent).toBe('Needs you');
    expect(screen.getByTestId('task-attempt-r-4kx9m2.t2').textContent).toBe('3 of 3 attempts');
  });
  it('renders only the header for no tasks', () => {
    render(<TaskTable tasks={[]} selectedId={null} onSelect={() => undefined} />);
    expect(screen.getByTestId('task-table').querySelectorAll('tbody tr')).toHaveLength(0);
  });
});
