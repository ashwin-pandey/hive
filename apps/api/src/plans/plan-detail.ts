import type { Reads } from '@orch/core/ports';
import type { Plan } from '@orch/core/types';
// The bare-builtin pattern `util/*` in eslint.config.js also matches this relative path.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { planEtag } from '../util/hashing';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { toIso } from '../util/iso-fields';
import { toApiPlan } from '../views/admin-views';

export function planDetailOf(db: Reads, plan: Plan): { plan: Record<string, unknown>; versions: Array<Record<string, unknown>>; etag: string } {
  return {
    plan: toApiPlan(plan),
    versions: db.listPlans(plan.run_id).map((p) => ({
      id: p.id,
      version: p.version,
      created_at: toIso(p.created_at),
      approved_at: p.approved_at === null ? null : toIso(p.approved_at),
    })),
    etag: planEtag(plan.body),
  };
}
