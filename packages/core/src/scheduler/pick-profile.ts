import type { EpochMs, PickInput, PickResult, Profile } from '../types';
import { accountParkedUntil } from './account-parked-until';
import { isSmallModel } from './is-small-model';

/**
 * Picks the profile for the next builder, qa or planner session, or says why none can run now.
 * Pure: no clock, no I/O. Stages run in order; a stage that empties the candidate list returns at once.
 */
export function pickProfile(input: PickInput): PickResult {
  const { role, builder_profile_id, profiles, accounts, sessions, disallowed_models, park_threshold, window_ms, now, prefer_capable } = input;

  // 1. Eligible profiles.
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  let candidates: Profile[] = profiles.filter((p) => {
    const account = accountById.get(p.account_id);
    return (
      p.state === 'active' &&
      p.roles.includes(role) &&
      !disallowed_models.includes(p.model) &&
      account !== undefined &&
      account.state === 'connected'
    );
  });
  if (candidates.length === 0) {
    return { ok: false, reason: 'waiting_profile', until: null };
  }

  // 2. QA never reuses the builder's profile.
  if (role === 'qa') {
    candidates = candidates.filter((p) => p.id !== builder_profile_id);
    if (candidates.length === 0) {
      return { ok: false, reason: 'waiting_qa', until: null };
    }
  }

  // 3. Skip profiles whose account is parked.
  const parkedUntils: Array<EpochMs | null> = [];
  const unparked: Profile[] = [];
  for (const p of candidates) {
    const account = accountById.get(p.account_id);
    if (account === undefined) {
      continue; // unreachable: stage 1 already required the account to exist
    }
    const profile_ids = profiles.filter((q) => q.account_id === account.id).map((q) => q.id);
    const park = accountParkedUntil({
      account, profile_ids, sessions, park_threshold, window_ms, now,
    });
    if (park.parked) {
      parkedUntils.push(park.until);
    } else {
      unparked.push(p);
    }
  }
  if (unparked.length === 0) {
    const known = parkedUntils.filter((u): u is EpochMs => u !== null);
    return {
      ok: false,
      reason: 'waiting_quota',
      until: known.length === 0 ? null : Math.min(...known),
    };
  }
  candidates = unparked;

  // 3b. Prefer a capable model: a retry (the attempt on a small one failed) and every QA review (the quality gate). When none can run (parked or off), a small one still may.
  if (prefer_capable === true) {
    const capable = candidates.filter((p) => !isSmallModel(p.model));
    if (capable.length > 0) candidates = capable;
  }

  // 4. Profiles with a free slot.
  const runningCount = (profileId: string): number =>
    sessions.filter((s) => s.profile_id === profileId && (s.state === 'starting' || s.state === 'running')).length;
  candidates = candidates.filter((p) => runningCount(p.id) < p.max_parallel);
  if (candidates.length === 0) {
    return { ok: false, reason: 'waiting_slot', until: null };
  }

  // 5. Fewest running sessions; ties go to the smaller id.
  const chosen = candidates
    .map((p) => ({ id: p.id, running: runningCount(p.id) }))
    .sort((a, b) => a.running - b.running || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
  return { ok: true, profile_id: chosen.id };
}
