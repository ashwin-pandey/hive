import { describe, it, expect } from 'vitest';
import { planDetailOf } from '../../src/plans/plan-detail';
import { createFakeDb } from '../helpers/fake-db';
import { makePlan, NOW } from '../helpers/rows';
import { planEtag } from '../../src/util/hashing';

describe('planDetailOf', () => {
  const v1 = makePlan({ approved_at: NOW });
  const v2 = makePlan({ id: 'r-4kx9m2.v2', version: 2, body: { tasks: [{ ...makePlan().body.tasks[0] }] }, created_at: NOW - 1000 });
  const db = createFakeDb({ plans: [v2, v1] });

  it('returns the plan view, every version in ascending order, and the quoted ETag of that plan body', () => {
    const d = planDetailOf(db.read, v2);
    expect(d.plan).toMatchObject({ id: 'r-4kx9m2.v2', version: 2, created_at: '2026-12-13T09:15:29.000Z', approved_at: null });
    expect(d.versions).toEqual([
      { id: 'r-4kx9m2.v1', version: 1, created_at: '2026-12-13T09:10:30.000Z', approved_at: '2026-12-13T09:15:30.000Z' },
      { id: 'r-4kx9m2.v2', version: 2, created_at: '2026-12-13T09:15:29.000Z', approved_at: null },
    ]);
    expect(d.etag).toBe(planEtag(v2.body));
    expect(d.etag).toMatch(/^"[0-9a-f]{64}"$/);
  });
  it('the ETag differs between versions with different bodies', () => {
    expect(planDetailOf(db.read, v1).etag).not.toBe(planDetailOf(db.read, v2).etag);
  });
});
