import { describe, expect, it } from 'vitest';
import { createIdempotencyRepo } from '../../src/repos/create-idempotency-repo';
import { makeRun, openRaw, seed } from '../helpers/fixtures';

const rec = (key: string, created_at: number, run_id: string | null = null) =>
  ({ key, request_hash: 'h-' + key, run_id, response_status: 201, response_body: '{"id":"x"}', created_at }) as never;

function setup() {
  const raw = openRaw();
  seed(raw, 'run', makeRun());
  return { raw, repo: createIdempotencyRepo(raw) };
}

describe('createIdempotencyRepo', () => {
  it('getIdempotency returns null for an unknown key', () => {
    expect(setup().repo.getIdempotency('nope')).toBeNull();
  });

  it('insertIdempotency then getIdempotency round-trips, with and without a run', () => {
    const { repo } = setup();
    repo.insertIdempotency(rec('k1', 1000, 'r-4kx9m2'));
    repo.insertIdempotency(rec('k2', 2000));
    expect(repo.getIdempotency('k1')).toEqual(rec('k1', 1000, 'r-4kx9m2'));
    expect(repo.getIdempotency('k2')?.run_id).toBeNull();
  });

  it('insertIdempotency throws on a duplicate key and on an unknown run', () => {
    const { repo } = setup();
    repo.insertIdempotency(rec('k1', 1000));
    expect(() => repo.insertIdempotency(rec('k1', 2000))).toThrow();
    expect(() => repo.insertIdempotency(rec('k3', 2000, 'r-zzzzzz'))).toThrow();
  });

  it('deleteIdempotencyBefore deletes rows with created_at strictly below the cutoff and returns the count', () => {
    const { repo } = setup();
    repo.insertIdempotency(rec('a', 1000));
    repo.insertIdempotency(rec('b', 2000));
    repo.insertIdempotency(rec('c', 3000));
    expect(repo.deleteIdempotencyBefore(2000)).toBe(1);
    expect(repo.getIdempotency('a')).toBeNull();
    expect(repo.getIdempotency('b')).not.toBeNull();
    expect(repo.deleteIdempotencyBefore(9999)).toBe(2);
    expect(repo.deleteIdempotencyBefore(9999)).toBe(0);
  });
});
