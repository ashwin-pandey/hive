import { useState } from 'react';
import type { ReactElement } from 'react';
import type { Account, Profile, Session, Settings } from '../api/types';
import { isOpenSession } from '../lib/capacity';
import { AccountRow } from './account-row';
import { ProfileForm } from './profile-form';
import { ProfilesList } from './profiles-list';

export function AccountsList(props: {
  accounts: Account[];
  profiles: Profile[];
  settings: Settings | null;
  nowMs: number;
  sessions?: Session[];
}): ReactElement {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const sessions = props.sessions ?? [];
  return (
    <div className="stack" style={{ gap: 12 }} data-testid="accounts-list">
      {props.accounts.map((account) => {
        const mine = props.profiles.filter((p) => p.account_id === account.id);
        const mineIds = new Set(mine.map((p) => p.id));
        return (
          <AccountRow
            key={account.id}
            account={account}
            nowMs={props.nowMs}
            profiles={mine}
            openSessions={sessions.filter((s) => isOpenSession(s) && mineIds.has(s.profile_id)).length}
            open={open[account.id] === true}
            onToggleOpen={() => setOpen((o) => ({ ...o, [account.id]: o[account.id] !== true }))}
          >
            <ProfilesList accountId={account.id} profiles={props.profiles} provider={account.provider} />
            <ProfileForm accountId={account.id} settings={props.settings} provider={account.provider} />
          </AccountRow>
        );
      })}
    </div>
  );
}
