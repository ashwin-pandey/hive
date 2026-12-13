import { describe, expect, it } from 'vitest';
import { createAccountRepo } from '../../src/repos/create-account-repo';
import { makeAccount, makeProfile, openRaw, seed } from '../helpers/fixtures';

function setup() {
  const raw = openRaw();
  return { raw, repo: createAccountRepo(raw) };
}

describe('createAccountRepo', () => {
  it('insertAccount then getAccount round-trips every field', () => {
    const { repo } = setup();
    const a = makeAccount({ max_sessions_per_5h: 20, limit_until: 99, five_hour_utilization: 0.39, five_hour_resets_at: 5000, seven_day_utilization: 0.1, seven_day_resets_at: 9000, rate_status: 'allowed_warning', rate_updated_at: 4000 });
    repo.insertAccount(a);
    expect(repo.getAccount('a_abc123' as never)).toEqual(a);
    expect(repo.getAccount('a_zzzzzz' as never)).toBeNull();
  });

  it('insertAccount throws on a duplicate label and on an invalid state', () => {
    const { repo } = setup();
    repo.insertAccount(makeAccount());
    expect(() => repo.insertAccount(makeAccount({ id: 'a_abc124' as never }))).toThrow();
    expect(() => repo.insertAccount(makeAccount({ id: 'a_abc125' as never, label: 'x', state: 'nope' as never }))).toThrow();
  });

  it('listAccounts and pageAccounts order by created_at then id ascending', () => {
    const { repo } = setup();
    repo.insertAccount(makeAccount({ id: 'a_abc125' as never, label: 'c', created_at: 3000 }));
    repo.insertAccount(makeAccount({ id: 'a_abc124' as never, label: 'b', created_at: 1000 }));
    repo.insertAccount(makeAccount({ id: 'a_abc123' as never, label: 'a', created_at: 1000 }));
    expect(repo.listAccounts().map((a) => a.id)).toEqual(['a_abc123', 'a_abc124', 'a_abc125']);
    const p = repo.pageAccounts({ limit: 2, offset: 1 });
    expect(p.items.map((a) => a.id)).toEqual(['a_abc124', 'a_abc125']);
    expect([p.total, p.limit, p.offset]).toEqual([3, 2, 1]);
  });

  it('updateAccount applies a partial patch', () => {
    const { repo } = setup();
    repo.insertAccount(makeAccount());
    repo.updateAccount('a_abc123' as never, { five_hour_utilization: 0.91, rate_status: 'allowed_warning', limit_until: 7000, state: 'disabled' });
    expect(repo.getAccount('a_abc123' as never)).toMatchObject({ five_hour_utilization: 0.91, rate_status: 'allowed_warning', limit_until: 7000, state: 'disabled', label: 'main' });
    repo.updateAccount('a_abc123' as never, { limit_until: null });
    expect(repo.getAccount('a_abc123' as never)?.limit_until).toBeNull();
  });

  it('updateAccount with an empty patch does nothing', () => {
    const { repo } = setup();
    repo.insertAccount(makeAccount());
    expect(() => repo.updateAccount('a_abc123' as never, {})).not.toThrow();
  });

  it('updateAccount throws "account not found: <id>" for a missing account, and when a CHECK fails or a column is not allowed', () => {
    const { repo } = setup();
    repo.insertAccount(makeAccount());
    expect(() => repo.updateAccount('a_zzzzzz' as never, { state: 'disabled' })).toThrow('account not found: a_zzzzzz');
    expect(() => repo.updateAccount('a_abc123' as never, { five_hour_utilization: 1.5 })).toThrow();
    expect(() => repo.updateAccount('a_abc123' as never, { id: 'a_x' } as never)).toThrow('unknown column: id');
  });

  it('deleteAccount removes the account; a missing account is a no-op', () => {
    const { repo } = setup();
    repo.insertAccount(makeAccount());
    repo.deleteAccount('a_abc123' as never);
    expect(repo.getAccount('a_abc123' as never)).toBeNull();
    expect(() => repo.deleteAccount('a_abc123' as never)).not.toThrow();
  });

  it('deleteAccount throws while a profile still uses the account (foreign key)', () => {
    const { raw, repo } = setup();
    repo.insertAccount(makeAccount());
    seed(raw, 'profile', makeProfile());
    expect(() => repo.deleteAccount('a_abc123' as never)).toThrow();
    expect(repo.getAccount('a_abc123' as never)).not.toBeNull();
  });
});
