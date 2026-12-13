import { describe, it, expect } from 'vitest';
import { purgeIdempotency } from '../../src/app/purge-idempotency';
import { makeDeps } from '../helpers/make-deps';
import { createFakeDb } from '../helpers/fake-db';
import { NOW } from '../helpers/rows';

const rec = (key: string, created_at: number) => ({ key, request_hash: 'h', run_id: null, response_status: 201, response_body: '{}', created_at });
const H = 3600000;

describe('purgeIdempotency', () => {
  it('deletes records older than idempotency_hours (24) and returns how many', () => {
    const deps = makeDeps({ db: createFakeDb({ idempotency: [rec('old1', NOW - 25 * H), rec('old2', NOW - 24 * H - 1), rec('edge', NOW - 24 * H), rec('new', NOW - H)] }) });
    expect(purgeIdempotency(deps)).toBe(2);
    expect(deps.db.state.idempotency.map((r: any) => r.key)).toEqual(['edge', 'new']);
  });
  it('returns 0 and changes nothing when all records are fresh', () => {
    const deps = makeDeps({ db: createFakeDb({ idempotency: [rec('a', NOW)] }) });
    expect(purgeIdempotency(deps)).toBe(0);
    expect(deps.db.state.idempotency.length).toBe(1);
  });
  it('uses config.retention.idempotency_hours', () => {
    const deps = makeDeps({ db: createFakeDb({ idempotency: [rec('a', NOW - 2 * H)] }) });
    deps.config.retention.idempotency_hours = 1;
    expect(purgeIdempotency(deps)).toBe(1);
  });
});
