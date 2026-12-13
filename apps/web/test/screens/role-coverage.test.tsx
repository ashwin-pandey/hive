// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { roleCoverage } from '../../src/lib/role-coverage';
import { RoleCoverage } from '../../src/components/role-coverage';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { Profile } from '../../src/api/types';

afterEach(() => cleanup());
const fixtureProfiles = Object.values(stateFromFixture('running').profiles);
const p = (id: string, roles: Profile['roles'], state: Profile['state'] = 'active'): Profile => ({ ...fixtureProfiles[0]!, id, roles, state });

describe('roleCoverage', () => {
  it('reports every role missing for no profiles', () => {
    expect(roleCoverage([])).toEqual({ missing: ['planner', 'builder', 'qa'], qaNeedsOtherProfile: false });
  });
  it('is covered with the fixture profiles', () => {
    expect(roleCoverage(fixtureProfiles)).toEqual({ missing: [], qaNeedsOtherProfile: false });
  });
  it('lists only the missing roles, in planner, builder, qa order', () => {
    expect(roleCoverage([p('a', ['builder'])]).missing).toEqual(['planner', 'qa']);
    expect(roleCoverage([p('a', ['qa']), p('b', ['planner'])]).missing).toEqual(['builder']);
  });
  it('ignores disabled profiles', () => {
    expect(roleCoverage([p('a', ['planner', 'builder', 'qa'], 'disabled')]).missing).toEqual(['planner', 'builder', 'qa']);
  });
  it('warns when one profile is the only builder and the only qa', () => {
    expect(roleCoverage([p('a', ['planner', 'builder', 'qa'])])).toEqual({ missing: [], qaNeedsOtherProfile: true });
  });
  it('does not warn when another profile also has qa', () => {
    expect(roleCoverage([p('a', ['planner', 'builder', 'qa']), p('b', ['qa'])]).qaNeedsOtherProfile).toBe(false);
  });
  it('does not warn when there are two builders', () => {
    expect(roleCoverage([p('a', ['planner', 'builder', 'qa']), p('b', ['builder'])]).qaNeedsOtherProfile).toBe(false);
  });
  it('does not warn when there is no qa profile at all', () => {
    expect(roleCoverage([p('a', ['planner', 'builder'])]).qaNeedsOtherProfile).toBe(false);
  });
});

describe('RoleCoverage', () => {
  it('shows the covered text', () => {
    render(<RoleCoverage profiles={fixtureProfiles} />);
    expect(screen.getByTestId('roles-coverage').textContent).toContain('Planner, builder and QA are covered');
    expect(screen.queryByTestId('roles-coverage-warning')).toBeNull();
  });
  it('lists the missing roles', () => {
    render(<RoleCoverage profiles={[p('a', ['builder'])]} />);
    const t = screen.getByTestId('roles-coverage').textContent ?? '';
    expect(t).toContain('Missing roles: Planner, QA');
    expect(t).not.toContain('are covered');
  });
  it('shows the QA warning', () => {
    render(<RoleCoverage profiles={[p('a', ['planner', 'builder', 'qa'])]} />);
    expect(screen.getByTestId('roles-coverage-warning').textContent).toBe('QA needs a profile different from the builder profile');
  });
});
