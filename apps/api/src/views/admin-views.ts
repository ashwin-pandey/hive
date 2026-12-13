import type { Account, Plan, Profile, RepoPolicy } from '@orch/core/types';
// The bare-builtin pattern `util/*` in eslint.config.js also matches this relative path.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { withIso } from '../util/iso-fields';

export const toApiAccount = (a: Account): Record<string, unknown> =>
  withIso(a, ['limit_until', 'five_hour_resets_at', 'seven_day_resets_at', 'rate_updated_at', 'created_at']);
export const toApiProfile = (p: Profile): Record<string, unknown> => withIso(p, ['created_at']);
export const toApiPlan = (p: Plan): Record<string, unknown> => withIso(p, ['created_at', 'approved_at']);
export const toApiRepoPolicy = (r: RepoPolicy): Record<string, unknown> => withIso(r, ['updated_at']);
