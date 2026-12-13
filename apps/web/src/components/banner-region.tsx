import type { ReactElement } from 'react';
import type { Account, GithubStatus } from '../api/types';
import { GhBanner } from './banners/gh-banner';
import { LimitBanner } from './banners/limit-banner';

export function BannerRegion(props: {
  github: GithubStatus | null;
  accounts: Account[];
  nowMs: number;
  showLimit: boolean;
}): ReactElement {
  const { github, accounts, nowMs, showLimit } = props;
  return (
    <div data-testid="banner-region" aria-live="polite">
      <GhBanner github={github} />
      {showLimit ? <LimitBanner accounts={accounts} run={null} nowMs={nowMs} /> : null}
    </div>
  );
}
