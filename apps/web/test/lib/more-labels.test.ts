import { describe, expect, it } from 'vitest';
import { severityBadge } from '../../src/lib/severity-badge';
import { usageTone } from '../../src/lib/usage-tone';
import { runProgressText } from '../../src/lib/run-progress-text';
import { stateFromFixture } from '../helpers/state-from-fixture';

describe('severityBadge', () => {
  it('maps the four severities', () => {
    expect(severityBadge('high')).toEqual({ tone: 'rust', label: 'High' });
    expect(severityBadge('medium')).toEqual({ tone: 'sun', label: 'Medium' });
    expect(severityBadge('low')).toEqual({ tone: 'muted', label: 'Low' });
    expect(severityBadge('info')).toEqual({ tone: 'muted', label: 'Info' });
  });
});

describe('usageTone', () => {
  it('is leaf below 70 percent', () => {
    expect(usageTone(0)).toBe('leaf');
    expect(usageTone(0.42)).toBe('leaf');
    expect(usageTone(0.6999)).toBe('leaf');
  });
  it('is sun from 70 to below 90 percent', () => {
    expect(usageTone(0.7)).toBe('sun');
    expect(usageTone(0.8999)).toBe('sun');
  });
  it('is rust from 90 percent', () => {
    expect(usageTone(0.9)).toBe('rust');
    expect(usageTone(1)).toBe('rust');
  });
});

describe('runProgressText', () => {
  it('shows merged of total', () => {
    const run = stateFromFixture('running').runs['r-4kx9m2']!;
    expect(runProgressText(run)).toBe('1 of 4 tasks');
  });
  it('shows No tasks yet when all counts are zero', () => {
    const run = stateFromFixture('plan-review').runs['r-4kx9m2']!;
    expect(runProgressText(run)).toBe('No tasks yet');
  });
  it('counts every state in the total', () => {
    const run = stateFromFixture('needs-you').runs['r-4kx9m2']!;
    expect(runProgressText(run)).toBe('1 of 4 tasks');
  });
});
