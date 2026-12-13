// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NeedsYouBanner } from '../../src/components/banners/needs-you-banner';
import { BudgetBanner } from '../../src/components/banners/budget-banner';
import { FinalCheckBanner } from '../../src/components/banners/final-check-banner';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());

describe('NeedsYouBanner', () => {
  const s = stateFromFixture('needs-you');
  const run = s.runs['r-4kx9m2']!;
  const tasks = Object.values(s.tasks);
  it('says how many tasks need you and links to the first one', () => {
    render(<NeedsYouBanner run={run} tasks={tasks} />);
    expect(screen.getByTestId('banner-needs-you').textContent).toContain('1 task needs you.');
    expect(screen.getByTestId('banner-needs-you-link').getAttribute('href')).toBe('/runs/r-4kx9m2?task=r-4kx9m2.t2');
  });
  it('uses the plural for several tasks and links to the lowest n', () => {
    const t3 = { ...tasks[2]!, state: 'needs_you' as const };
    const many = [tasks[0]!, tasks[1]!, t3, tasks[3]!];
    const r = { ...run, task_counts: { ...run.task_counts, needs_you: 2 } };
    render(<NeedsYouBanner run={r} tasks={many} />);
    expect(screen.getByTestId('banner-needs-you').textContent).toContain('2 tasks need you.');
    expect(screen.getByTestId('banner-needs-you-link').getAttribute('href')).toBe('/runs/r-4kx9m2?task=r-4kx9m2.t2');
  });
  it('renders nothing when no task needs you', () => {
    const r = stateFromFixture('running').runs['r-4kx9m2']!;
    const { container } = render(<NeedsYouBanner run={r} tasks={[]} />);
    expect(container.firstChild).toBeNull();
  });
  it('omits the link when the tasks are not loaded yet', () => {
    render(<NeedsYouBanner run={run} tasks={[]} />);
    expect(screen.getByTestId('banner-needs-you')).toBeTruthy();
    expect(screen.queryByTestId('banner-needs-you-link')).toBeNull();
  });
});

describe('BudgetBanner', () => {
  const run = { ...stateFromFixture('running').runs['r-4kx9m2']!, state: 'paused' as const, pause_reason: 'budget' as const, sessions_used: 22, session_budget: 22 };
  it('shows usage and a resume button', async () => {
    const onResume = vi.fn();
    render(<BudgetBanner run={run} onResume={onResume} />);
    expect(screen.getByTestId('banner-budget').textContent).toContain('Session budget used (22 of 22). Resume adds 10 sessions.');
    await userEvent.click(screen.getByTestId('banner-budget-resume'));
    expect(onResume).toHaveBeenCalledTimes(1);
  });
  it('renders nothing for another pause reason or state', () => {
    const { container, rerender } = render(<BudgetBanner run={{ ...run, pause_reason: 'user' }} onResume={() => undefined} />);
    expect(container.firstChild).toBeNull();
    rerender(<BudgetBanner run={{ ...run, state: 'running', pause_reason: null }} onResume={() => undefined} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('FinalCheckBanner', () => {
  const run = { ...stateFromFixture('running').runs['r-4kx9m2']!, state: 'paused' as const, pause_reason: 'final_check_failed' as const };
  it('explains the failure and offers resume', async () => {
    const onResume = vi.fn();
    render(<FinalCheckBanner run={run} onResume={onResume} />);
    expect(screen.getByTestId('banner-final-check').textContent).toContain('Final checks failed after 2 fix rounds. Resume to run them again.');
    await userEvent.click(screen.getByTestId('banner-final-check-resume'));
    expect(onResume).toHaveBeenCalledTimes(1);
  });
  it('renders nothing for other pause reasons', () => {
    const { container } = render(<FinalCheckBanner run={{ ...run, pause_reason: 'budget' }} onResume={() => undefined} />);
    expect(container.firstChild).toBeNull();
  });
});
