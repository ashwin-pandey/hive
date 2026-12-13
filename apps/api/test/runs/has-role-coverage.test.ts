import { describe, it, expect } from 'vitest';
import { hasRoleCoverage } from '../../src/runs/has-role-coverage';
import { makeAccount, makeProfile } from '../helpers/rows';

const acc = [makeAccount()];
const planner = makeProfile({ id: 'pf_aaaaaa', roles: ['planner'] });
const builder = makeProfile({ id: 'pf_bbbbbb', roles: ['builder'] });
const qa = makeProfile({ id: 'pf_cccccc', roles: ['qa'] });

describe('hasRoleCoverage', () => {
  it('true when planner, builder and a different qa profile exist', () => {
    expect(hasRoleCoverage([planner, builder, qa], acc, [])).toBe(true);
  });
  it('true when one profile does planner+builder+qa and another does qa', () => {
    const all = makeProfile({ id: 'pf_dddddd', roles: ['planner', 'builder', 'qa'] });
    expect(hasRoleCoverage([all, qa], acc, [])).toBe(true);
  });
  it('false when the only qa-capable profile is the only builder profile (no independence)', () => {
    const both = makeProfile({ id: 'pf_eeeeee', roles: ['builder', 'qa'] });
    expect(hasRoleCoverage([planner, both], acc, [])).toBe(false);
  });
  it('false when a role is missing', () => {
    expect(hasRoleCoverage([builder, qa], acc, [])).toBe(false);
    expect(hasRoleCoverage([planner, qa], acc, [])).toBe(false);
    expect(hasRoleCoverage([planner, builder], acc, [])).toBe(false);
    expect(hasRoleCoverage([], acc, [])).toBe(false);
  });
  it('ignores disabled profiles and profiles whose account is not connected', () => {
    expect(hasRoleCoverage([planner, builder, { ...qa, state: 'disabled' }], acc, [])).toBe(false);
    expect(hasRoleCoverage([planner, builder, qa], [makeAccount({ state: 'disabled' })], [])).toBe(false);
    expect(hasRoleCoverage([planner, builder, qa], [], [])).toBe(false);
  });
  it('ignores profiles whose model is disallowed', () => {
    expect(hasRoleCoverage([planner, builder, { ...qa, model: 'opus' }], acc, ['opus'])).toBe(false);
    expect(hasRoleCoverage([planner, builder, qa], acc, ['opus'])).toBe(true);
  });
});
