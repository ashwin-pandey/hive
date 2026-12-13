import type { Role } from '@orch/core/enums';
import type { Account, Profile } from '@orch/core/types';

export function hasRoleCoverage(profiles: Profile[], accounts: Account[], disallowedModels: string[]): boolean {
  const connected = new Set(accounts.filter((a) => a.state === 'connected').map((a) => a.id));
  const usable = profiles.filter((p) => p.state === 'active' && connected.has(p.account_id) && !disallowedModels.includes(p.model));
  const withRole = (role: Role): Profile[] => usable.filter((p) => p.roles.includes(role));
  if (withRole('planner').length === 0) return false;
  const qa = withRole('qa');
  return withRole('builder').some((b) => qa.some((q) => q.id !== b.id));
}
