import type { ReactElement } from 'react';
import type { GithubStatus } from '../../api/types';
import { Banner } from '../banner';

export function GhBanner(props: { github: GithubStatus | null }): ReactElement | null {
  const { github } = props;
  if (github === null || github.ok) {
    return null;
  }
  return (
    <Banner tone="rust" testid="banner-gh">
      GitHub CLI is not signed in. Run `gh auth login` in a terminal, then reload.
    </Banner>
  );
}
