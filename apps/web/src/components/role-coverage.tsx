import type { ReactElement } from 'react';
import type { Profile, Role } from '../api/types';
import { roleCoverage } from '../lib/role-coverage';

const ROLE_LABELS: Record<Role, string> = {
  planner: 'Planner',
  builder: 'Builder',
  qa: 'QA',
};
const ROLES: Role[] = ['planner', 'builder', 'qa'];

export function RoleCoverage({ profiles, capacity }: { profiles: Profile[]; capacity?: number }): ReactElement {
  const { missing, qaNeedsOtherProfile } = roleCoverage(profiles);
  const active = profiles.filter((p) => p.state === 'active');

  return (
    <div data-testid="roles-coverage" className="stack" style={{ gap: 8 }}>
      <div className="row wrapf" style={{ gap: 8 }}>
        {ROLES.map((r) => {
          const n = active.filter((p) => p.roles.includes(r)).length;
          return (
            <span key={r} className={'chip ' + (n > 0 ? 'c-good' : 'c-bad')}>
              {ROLE_LABELS[r]}: {n} profile{n === 1 ? '' : 's'}
            </span>
          );
        })}
        {capacity !== undefined ? <span className="chip c-mute">Session capacity: {capacity}</span> : null}
      </div>
      {missing.length === 0 ? (
        <p className="sr-only">Planner, builder and QA are covered</p>
      ) : (
        <p style={{ fontSize: 13 }}>Missing roles: {missing.map((role) => ROLE_LABELS[role]).join(', ')}</p>
      )}
      {qaNeedsOtherProfile && (
        <p data-testid="roles-coverage-warning" style={{ fontSize: 13 }}>QA needs a profile different from the builder profile</p>
      )}
    </div>
  );
}
