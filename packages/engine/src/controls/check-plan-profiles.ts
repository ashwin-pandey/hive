// Reasons why the configured profiles cannot run a plan. Pure: no I/O, no clock.
// Bare '@orch/core' has no exports entry, so the core types are imported by subpath (see engine-state.ts).
import type { Account, Profile } from '@orch/core/types';

export function checkPlanProfiles(i: { profiles: Profile[]; accounts: Account[]; disallowed_models: string[] }): string[] {
  const connected = new Set(i.accounts.filter((a) => a.state === 'connected').map((a) => a.id));
  const usable = i.profiles.filter(
    (p) => p.state === 'active' && connected.has(p.account_id) && !i.disallowed_models.includes(p.model),
  );
  const builders = usable.filter((p) => p.roles.includes('builder'));
  const qas = usable.filter((p) => p.roles.includes('qa'));

  const errors: string[] = [];
  if (builders.length === 0) errors.push('no usable builder profile');
  if (qas.length === 0) errors.push('no usable qa profile');
  if (builders.length > 0 && qas.length > 0) {
    const independent = builders.some((b) => qas.some((q) => q.id !== b.id));
    if (!independent) errors.push('qa profile must differ from the builder profile');
  }
  return errors;
}
