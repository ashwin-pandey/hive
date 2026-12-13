import type { ReactElement } from 'react';
import type { Profile, Role } from '../api/types';
import { roleCoverage } from '../lib/role-coverage';

const ROLE_LABELS: Record<Role, string> = {
  planner: 'Planner',
  builder: 'Builder',
  qa: 'QA',
};

export function RoleCoverage({ profiles }: { profiles: Profile[] }): ReactElement {
  const { missing, qaNeedsOtherProfile } = roleCoverage(profiles);

  return (
    <div data-testid="roles-coverage" className="stack">
      {missing.length === 0 ? (
        <p style={{ color: 'var(--leaf)' }}>Planner, builder and QA are covered</p>
      ) : (
        <p>Missing roles: {missing.map((role) => ROLE_LABELS[role]).join(', ')}</p>
      )}
      {qaNeedsOtherProfile && (
        <p data-testid="roles-coverage-warning">QA needs a profile different from the builder profile</p>
      )}
    </div>
  );
}
