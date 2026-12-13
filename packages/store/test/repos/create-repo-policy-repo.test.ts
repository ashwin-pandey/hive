import { describe, expect, it } from 'vitest';
import { createRepoPolicyRepo } from '../../src/repos/create-repo-policy-repo';
import { openRaw } from '../helpers/fixtures';

function setup() {
  const raw = openRaw();
  return { raw, repo: createRepoPolicyRepo(raw) };
}

describe('createRepoPolicyRepo', () => {
  it('getRepoPolicy returns null for an unknown repo', () => {
    expect(setup().repo.getRepoPolicy('o/r')).toBeNull();
  });

  it('upsertRepoPolicy then getRepoPolicy round-trips require_ticket as a boolean and test_argv as an array', () => {
    const { repo } = setup();
    repo.upsertRepoPolicy({ repo: 'solarsquare/app', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: 5000 });
    expect(repo.getRepoPolicy('solarsquare/app')).toEqual({ repo: 'solarsquare/app', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: 5000 });
  });

  it('upsertRepoPolicy stores test_argv null and require_ticket false', () => {
    const { raw, repo } = setup();
    repo.upsertRepoPolicy({ repo: 'o/r', require_ticket: false, test_argv: null, updated_at: 1 });
    expect(repo.getRepoPolicy('o/r')).toEqual({ repo: 'o/r', require_ticket: false, test_argv: null, updated_at: 1 });
    expect(raw.prepare('SELECT require_ticket, test_argv FROM repo_policy').all()).toEqual([{ require_ticket: 0, test_argv: null }]);
  });

  it('upsertRepoPolicy on an existing repo replaces every field', () => {
    const { raw, repo } = setup();
    repo.upsertRepoPolicy({ repo: 'o/r', require_ticket: false, test_argv: null, updated_at: 1 });
    repo.upsertRepoPolicy({ repo: 'o/r', require_ticket: true, test_argv: ['npm', 'test'], updated_at: 2 });
    expect(repo.getRepoPolicy('o/r')).toEqual({ repo: 'o/r', require_ticket: true, test_argv: ['npm', 'test'], updated_at: 2 });
    expect(raw.prepare('SELECT COUNT(*) AS c FROM repo_policy').get()).toEqual({ c: 1 });
  });
});
