// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GhBanner } from '../../src/components/banners/gh-banner';
import { LimitBanner } from '../../src/components/banners/limit-banner';
import { AwaitingPlanBanner } from '../../src/components/banners/awaiting-plan-banner';
import { formatClock } from '../../src/lib/format';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const NOW = Date.parse('2026-12-13T10:00:00.000Z');

describe('GhBanner', () => {
  it('renders nothing when github is unknown or ok', () => {
    const { container, rerender } = render(<GhBanner github={null} />);
    expect(container.firstChild).toBeNull();
    rerender(<GhBanner github={{ ok: true, message: 'ok', checked_at: 'x' }} />);
    expect(container.firstChild).toBeNull();
  });
  it('shows the sign-in instruction as an alert when not ok', () => {
    render(<GhBanner github={{ ok: false, message: 'no', checked_at: 'x' }} />);
    const el = screen.getByTestId('banner-gh');
    expect(el.getAttribute('role')).toBe('alert');
    expect(el.textContent).toBe('GitHub CLI is not signed in. Run `gh auth login` in a terminal, then reload.');
  });
});

describe('LimitBanner', () => {
  const limited = stateFromFixture('limit-banner');
  const accounts = Object.values(limited.accounts);
  const run = limited.runs['r-4kx9m2']!;
  it('renders nothing when no account is limited and the run is not paused for a limit', () => {
    const s = stateFromFixture('running');
    const { container } = render(<LimitBanner accounts={Object.values(s.accounts)} run={s.runs['r-4kx9m2']!} nowMs={NOW} />);
    expect(container.firstChild).toBeNull();
  });
  it('names the limited account and the reset time', () => {
    render(<LimitBanner accounts={accounts} run={null} nowMs={NOW} />);
    expect(screen.getByTestId('banner-limit').textContent).toContain(`Usage limit reached on work. Resets at ${formatClock('2026-12-13T13:00:00.000Z')}.`);
    expect(screen.queryByTestId('banner-limit-resume')).toBeNull();
  });
  it('on a run paused for a limit shows a resume button that is disabled until the reset', async () => {
    const onResume = vi.fn();
    render(<LimitBanner accounts={accounts} run={run} nowMs={NOW} onResume={onResume} />);
    const btn = screen.getByTestId('banner-limit-resume') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    await userEvent.click(btn);
    expect(onResume).not.toHaveBeenCalled();
  });
  it('enables resume once the limit has passed and calls onResume', async () => {
    const onResume = vi.fn();
    render(<LimitBanner accounts={accounts} run={run} nowMs={Date.parse('2026-12-13T13:00:01.000Z')} onResume={onResume} />);
    const btn = screen.getByTestId('banner-limit-resume') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(screen.getByTestId('banner-limit').textContent).toContain('Usage limit reached. You can resume now.');
    await userEvent.click(btn);
    expect(onResume).toHaveBeenCalledTimes(1);
  });
  it('ignores disabled accounts', () => {
    const disabled = accounts.map((a) => ({ ...a, state: 'disabled' as const }));
    const { container } = render(<LimitBanner accounts={disabled} run={null} nowMs={NOW} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('AwaitingPlanBanner', () => {
  const base = stateFromFixture('plan-review').runs['r-4kx9m2']!;
  it('says a plan is ready when awaiting approval and links to the plan page', () => {
    render(<AwaitingPlanBanner run={base} />);
    expect(screen.getByTestId('banner-awaiting-plan').textContent).toContain('A plan is ready for your review.');
    expect(screen.getByTestId('banner-awaiting-plan-link').getAttribute('href')).toBe('/runs/r-4kx9m2/plan');
  });
  it('says the planner is working while planning', () => {
    render(<AwaitingPlanBanner run={{ ...base, state: 'planning' }} />);
    expect(screen.getByTestId('banner-awaiting-plan').textContent).toContain('The planner is working on a plan.');
  });
  it('renders nothing for a running run', () => {
    const { container } = render(<AwaitingPlanBanner run={{ ...base, state: 'running' }} />);
    expect(container.firstChild).toBeNull();
  });
});
