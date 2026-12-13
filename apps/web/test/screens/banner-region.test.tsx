// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BannerRegion } from '../../src/components/banner-region';
import { stateFromFixture } from '../helpers/state-from-fixture';

afterEach(() => cleanup());
const NOW = Date.parse('2026-12-13T10:00:00.000Z');
const limited = Object.values(stateFromFixture('limit-banner').accounts);
const fine = Object.values(stateFromFixture('running').accounts);
const ok = { ok: true, message: 'm', checked_at: 'x' };
const bad = { ok: false, message: 'm', checked_at: 'x' };

describe('BannerRegion', () => {
  it('is always rendered as a polite live region', () => {
    render(<BannerRegion github={null} accounts={[]} nowMs={NOW} showLimit />);
    expect(screen.getByTestId('banner-region').getAttribute('aria-live')).toBe('polite');
    expect(screen.getByTestId('banner-region').children).toHaveLength(0);
  });
  it('shows the GitHub banner when github is not signed in', () => {
    render(<BannerRegion github={bad} accounts={fine} nowMs={NOW} showLimit />);
    expect(screen.getByTestId('banner-gh')).toBeTruthy();
  });
  it('shows no GitHub banner when it is ok', () => {
    render(<BannerRegion github={ok} accounts={fine} nowMs={NOW} showLimit />);
    expect(screen.queryByTestId('banner-gh')).toBeNull();
  });
  it('shows the limit banner for a limited account when showLimit is true', () => {
    render(<BannerRegion github={ok} accounts={limited} nowMs={NOW} showLimit />);
    expect(screen.getByTestId('banner-limit').textContent).toContain('Usage limit reached on work.');
    expect(screen.queryByTestId('banner-limit-resume')).toBeNull();
  });
  it('hides the limit banner when showLimit is false', () => {
    render(<BannerRegion github={ok} accounts={limited} nowMs={NOW} showLimit={false} />);
    expect(screen.queryByTestId('banner-limit')).toBeNull();
  });
  it('shows both banners together, GitHub first', () => {
    render(<BannerRegion github={bad} accounts={limited} nowMs={NOW} showLimit />);
    const ids = [...screen.getByTestId('banner-region').children].map((c) => c.getAttribute('data-testid'));
    expect(ids).toEqual(['banner-gh', 'banner-limit']);
  });
});
