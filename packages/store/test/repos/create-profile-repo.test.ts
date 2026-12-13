import { describe, expect, it } from 'vitest';
import { createProfileRepo } from '../../src/repos/create-profile-repo';
import { makeAccount, makeProfile, makeRun, makeSession, makeTask, openRaw, seed } from '../helpers/fixtures';

function setup() {
  const raw = openRaw();
  seed(raw, 'account', makeAccount());
  seed(raw, 'account', makeAccount({ id: 'a_abc124' as never, label: 'second' }));
  return { raw, repo: createProfileRepo(raw) };
}

describe('createProfileRepo', () => {
  it('insertProfile then getProfile round-trips roles as an array', () => {
    const { repo } = setup();
    const p = makeProfile({ roles: ['builder', 'qa'], max_parallel: 2, model: 'sonnet' });
    repo.insertProfile(p);
    expect(repo.getProfile('pf_abc123' as never)).toEqual(p);
    expect(repo.getProfile('pf_zzzzzz' as never)).toBeNull();
  });

  it('insertProfile throws for an unknown model, empty roles, an unknown account and a duplicate (account, label)', () => {
    const { repo } = setup();
    expect(() => repo.insertProfile(makeProfile({ model: 'gpt' as never }))).toThrow();
    expect(() => repo.insertProfile(makeProfile({ roles: [] }))).toThrow();
    expect(() => repo.insertProfile(makeProfile({ account_id: 'a_zzzzzz' as never }))).toThrow();
    repo.insertProfile(makeProfile());
    expect(() => repo.insertProfile(makeProfile({ id: 'pf_abc124' as never }))).toThrow();
  });

  it('listProfiles orders by created_at then id; pageProfiles filters by account and reports its total', () => {
    const { repo } = setup();
    repo.insertProfile(makeProfile({ id: 'pf_abc125' as never, label: 'c', created_at: 3000 }));
    repo.insertProfile(makeProfile({ id: 'pf_abc124' as never, label: 'b', created_at: 1000 }));
    repo.insertProfile(makeProfile({ id: 'pf_abc123' as never, label: 'a', created_at: 1000 }));
    repo.insertProfile(makeProfile({ id: 'pf_abc126' as never, account_id: 'a_abc124' as never, label: 'a', created_at: 500 }));
    expect(repo.listProfiles().map((p) => p.id)).toEqual(['pf_abc126', 'pf_abc123', 'pf_abc124', 'pf_abc125']);
    const page = repo.pageProfiles('a_abc123' as never, { limit: 2, offset: 0 });
    expect(page.items.map((p) => p.id)).toEqual(['pf_abc123', 'pf_abc124']);
    expect([page.total, page.limit, page.offset]).toEqual([3, 2, 0]);
  });

  it('updateProfile applies a partial patch, serializing roles', () => {
    const { repo } = setup();
    repo.insertProfile(makeProfile());
    repo.updateProfile('pf_abc123' as never, { roles: ['qa'], state: 'disabled', max_parallel: 3 });
    expect(repo.getProfile('pf_abc123' as never)).toMatchObject({ roles: ['qa'], state: 'disabled', max_parallel: 3, label: 'b1' });
  });

  it('updateProfile throws "profile not found: <id>" for a missing profile and for a column that is not allowed', () => {
    const { repo } = setup();
    repo.insertProfile(makeProfile());
    expect(() => repo.updateProfile('pf_zzzzzz' as never, { state: 'disabled' })).toThrow('profile not found: pf_zzzzzz');
    expect(() => repo.updateProfile('pf_abc123' as never, { account_id: 'a_abc124' } as never)).toThrow('unknown column: account_id');
    expect(() => repo.updateProfile('pf_abc123' as never, {})).not.toThrow();
  });

  it('deleteProfile removes it; missing is a no-op; a profile with sessions cannot be deleted', () => {
    const { raw, repo } = setup();
    repo.insertProfile(makeProfile());
    repo.insertProfile(makeProfile({ id: 'pf_abc124' as never, label: 'b2' }));
    seed(raw, 'run', makeRun());
    seed(raw, 'task', makeTask(1));
    seed(raw, 'session', makeSession({ profile_id: 'pf_abc124' as never }));
    repo.deleteProfile('pf_abc123' as never);
    expect(repo.getProfile('pf_abc123' as never)).toBeNull();
    expect(() => repo.deleteProfile('pf_abc123' as never)).not.toThrow();
    expect(() => repo.deleteProfile('pf_abc124' as never)).toThrow();
  });
});
