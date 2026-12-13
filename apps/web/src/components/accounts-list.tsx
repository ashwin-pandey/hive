import type { ReactElement } from 'react';
import type { Account, Profile, Settings } from '../api/types';
import { AccountRow } from './account-row';
import { ProfileForm } from './profile-form';
import { ProfilesList } from './profiles-list';

export function AccountsList(props: {
  accounts: Account[];
  profiles: Profile[];
  settings: Settings | null;
  nowMs: number;
}): ReactElement {
  return (
    <div className="stack" data-testid="accounts-list">
      {props.accounts.flatMap((account) => [
        <AccountRow key={account.id} account={account} nowMs={props.nowMs} />,
        <ProfilesList key={'profiles-' + account.id} accountId={account.id} profiles={props.profiles} />,
        <ProfileForm key={'form-' + account.id} accountId={account.id} settings={props.settings} />,
      ])}
    </div>
  );
}
