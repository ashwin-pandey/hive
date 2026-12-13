import type { Profile, Role } from '../api/types';

const REQUIRED_ROLES: Role[] = ['planner', 'builder', 'qa'];

export function roleCoverage(profiles: Profile[]): { missing: Role[]; qaNeedsOtherProfile: boolean } {
  const active = profiles.filter((p) => p.state === 'active');
  const missing = REQUIRED_ROLES.filter((role) => !active.some((p) => p.roles.includes(role)));

  const builders = active.filter((p) => p.roles.includes('builder'));
  const qas = active.filter((p) => p.roles.includes('qa'));
  const qaNeedsOtherProfile =
    builders.length === 1 && qas.length > 0 && qas.every((p) => p.id === builders[0]!.id);

  return { missing, qaNeedsOtherProfile };
}
