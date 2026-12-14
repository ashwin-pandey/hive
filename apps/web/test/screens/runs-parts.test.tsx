// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunsFilter, inView } from '../../src/components/runs-filter';
import { RunsTable } from '../../src/components/runs-table';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const NOW = Date.parse('2026-12-13T10:00:00.000Z');

describe('RunsFilter', () => {
  it('is a group of four pills with the current one pressed', () => {
    render(<RunsFilter value="needs" onChange={() => undefined} />);
    expect([...screen.getByTestId('runs-filter').querySelectorAll('button')].map((b) => b.textContent)).toEqual(['All', 'Active', 'Needs you', 'Done']);
    expect(screen.getByTestId('runs-filter-needs').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('runs-filter-all').getAttribute('aria-pressed')).toBe('false');
  });
  it('reports the clicked view', async () => {
    const onChange = vi.fn();
    render(<RunsFilter value="all" onChange={onChange} />);
    await userEvent.click(screen.getByTestId('runs-filter-done'));
    expect(onChange).toHaveBeenLastCalledWith('done');
  });
  it('groups runs: active, needs you and done', () => {
    const running = stateFromFixture('running').runs['r-4kx9m2']!;
    const needs = stateFromFixture('needs-you').runs['r-4kx9m2']!;
    expect(inView(running, 'active')).toBe(true);
    expect(inView(running, 'done')).toBe(false);
    expect(inView(needs, 'needs')).toBe(true);
    expect(inView({ ...running, state: 'cancelled' }, 'done')).toBe(true);
    expect(inView(running, 'all')).toBe(true);
  });
});

describe('RunsTable', () => {
  const running = stateFromFixture('running').runs['r-4kx9m2']!;
  const needsYou = stateFromFixture('needs-you').runs['r-4kx9m2']!;
  it('renders one row with goal link, repo, state badge, progress, ticket and updated', () => {
    render(<RunsTable runs={[running]} onOpen={() => undefined} nowMs={NOW} />);
    expect(screen.getByTestId('runs-table').tagName).toBe('TABLE');
    expect(screen.getByTestId('run-row-r-4kx9m2')).toBeTruthy();
    const link = screen.getByTestId('run-link-r-4kx9m2');
    expect(link.textContent).toBe('Add pagination to the tickets endpoint');
    expect(link.getAttribute('href')).toBe('/runs/r-4kx9m2');
    expect(screen.getByTestId('run-row-r-4kx9m2').textContent).toContain('solarsquare/itt-api');
    expect(screen.getByTestId('run-state-r-4kx9m2').textContent).toBe('Running');
    expect(screen.getByTestId('run-progress-r-4kx9m2').textContent).toBe('1 of 4 tasks');
    expect(screen.getByTestId('run-row-r-4kx9m2').textContent).toContain('ITT-412');
  });
  it('shows no needs-you chip when nothing needs you', () => {
    render(<RunsTable runs={[running]} onOpen={() => undefined} nowMs={NOW} />);
    expect(screen.queryByTestId('run-needs-you-r-4kx9m2')).toBeNull();
  });
  it('shows a needs-you chip with the count', () => {
    render(<RunsTable runs={[needsYou]} onOpen={() => undefined} nowMs={NOW} />);
    expect(screen.getByTestId('run-needs-you-r-4kx9m2').textContent).toBe('1 need you');
  });
  it('shows No tasks yet and a dash for a missing ticket', () => {
    const fresh = stateFromFixture('plan-review').runs['r-4kx9m2']!;
    render(<RunsTable runs={[{ ...fresh, ticket: null }]} onOpen={() => undefined} nowMs={NOW} />);
    expect(screen.getByTestId('run-progress-r-4kx9m2').textContent).toBe('No tasks yet');
    expect(screen.getByTestId('run-state-r-4kx9m2').textContent).toBe('Awaiting approval');
  });
  it('keeps the given row order', () => {
    const other = { ...running, id: 'r-aaaaaa' };
    render(<RunsTable runs={[other, running]} onOpen={() => undefined} nowMs={NOW} />);
    const ids = [...screen.getByTestId('runs-table').querySelectorAll('tr[data-testid^="run-row-"]')].map((r) => r.getAttribute('data-testid'));
    expect(ids).toEqual(['run-row-r-aaaaaa', 'run-row-r-4kx9m2']);
  });
  it('calls onOpen with the run id when the goal link is clicked', async () => {
    window.history.replaceState({}, '', '/runs');
    const onOpen = vi.fn();
    render(<RunsTable runs={[running]} onOpen={onOpen} nowMs={NOW} />);
    await userEvent.click(screen.getByTestId('run-link-r-4kx9m2'));
    expect(onOpen).toHaveBeenCalledWith('r-4kx9m2');
    expect(window.location.pathname).toBe('/runs/r-4kx9m2');
  });
});
