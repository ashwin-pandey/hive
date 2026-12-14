import type { NeedsYouReason } from '../api/types';

const NEEDS_YOU_TEXT: Record<NeedsYouReason, string> = {
  attempts_exhausted: 'Out of attempts',
  infra_exhausted: 'Out of retries after infrastructure errors',
  conflicts_exhausted: 'Could not resolve merge conflicts',
  blocked: 'The agent reported it is blocked',
  needs_input: 'The agent needs your input',
  permission_blocked: 'A needed action was blocked by the permission preset',
};

export function needsYouText(reason: NeedsYouReason): string {
  return NEEDS_YOU_TEXT[reason];
}
