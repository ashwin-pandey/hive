// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ChecksList } from '../../src/components/checks-list';
import { FindingsList } from '../../src/components/findings-list';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());

describe('ChecksList', () => {
  const fail = stateFromFixture('needs-you').checks['r-4kx9m2.t2']!;
  const pass = stateFromFixture('running').checks['r-4kx9m2.t1']!;
  it('shows a loading note while undefined', () => {
    render(<ChecksList checks={undefined} error={false} />);
    expect(screen.getByTestId('task-checks-loading')).toBeTruthy();
    expect(screen.getByTestId('task-checks')).toBeTruthy();
  });
  it('shows an error note', () => {
    render(<ChecksList checks={undefined} error />);
    expect(screen.getByTestId('task-checks-error')).toBeTruthy();
    expect(screen.queryByTestId('task-checks-loading')).toBeNull();
  });
  it('shows the empty text', () => {
    render(<ChecksList checks={[]} error={false} />);
    expect(screen.getByTestId('task-checks-empty').textContent).toBe('No checks yet.');
  });
  it('renders passing rows with label, status badge, duration and attempt', () => {
    render(<ChecksList checks={pass} error={false} />);
    expect(screen.getByTestId('check-1').textContent).toContain('Changed files within scope');
    expect(screen.getByTestId('check-status-1').textContent).toBe('Pass');
    expect(screen.getByTestId('check-2').textContent).toContain('Unit tests');
    expect(screen.getByTestId('check-1').textContent).toContain(`${pass[0]!.duration_ms} ms`);
  });
  it('shows a failed check as Fail', () => {
    render(<ChecksList checks={fail} error={false} />);
    expect(screen.getByTestId('check-status-9').textContent).toBe('Fail');
  });
  it('hides the output until toggled, then shows output_tail in a mono block', async () => {
    render(<ChecksList checks={fail} error={false} />);
    expect(screen.queryByTestId('check-output-9')).toBeNull();
    await userEvent.click(screen.getByTestId('check-toggle-9'));
    const out = screen.getByTestId('check-output-9');
    expect(out.textContent).toBe(fail[0]!.output_tail);
    expect(out.className).toContain('mono');
    await userEvent.click(screen.getByTestId('check-toggle-9'));
    expect(screen.queryByTestId('check-output-9')).toBeNull();
  });
  it('toggles rows independently', async () => {
    render(<ChecksList checks={pass} error={false} />);
    await userEvent.click(screen.getByTestId('check-toggle-1'));
    expect(screen.queryByTestId('check-output-1')).not.toBeNull();
    expect(screen.queryByTestId('check-output-2')).toBeNull();
  });
});

describe('FindingsList', () => {
  const findings = stateFromFixture('needs-you').findings['r-4kx9m2.t2']!;
  it('shows the empty text for no findings', () => {
    render(<FindingsList findings={[]} />);
    expect(screen.getByTestId('task-findings-empty').textContent).toBe('No findings.');
    expect(screen.getByTestId('task-findings')).toBeTruthy();
  });
  it('shows a loading note while undefined', () => {
    render(<FindingsList findings={undefined} />);
    expect(screen.getByTestId('task-findings-loading')).toBeTruthy();
  });
  it('renders severity badge, file:line and reason', () => {
    render(<FindingsList findings={findings} />);
    const row = screen.getByTestId('finding-3');
    expect(row.textContent).toContain('Medium');
    expect(row.textContent).toContain('src/tickets.ts:42');
    expect(row.textContent).toContain('Offset is not validated');
  });
  it('omits the line when absent and shows a placeholder without a file', () => {
    const base = findings[0]!;
    render(<FindingsList findings={[{ ...base, id: 10, line: null }, { ...base, id: 11, file: null, line: null }]} />);
    expect(screen.getByTestId('finding-10').textContent).toContain('src/tickets.ts');
    expect(screen.getByTestId('finding-10').textContent).not.toContain('src/tickets.ts:');
    expect(screen.getByTestId('finding-11').textContent).toContain('(no file)');
  });
});
