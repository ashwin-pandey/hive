import type { ReactElement } from 'react';
import type { Account, Run } from '../../api/types';
import { formatClock } from '../../lib/format';
import { Banner } from '../banner';

interface LimitedAccount {
  label: string;
  until: string;
  untilMs: number;
}

export function LimitBanner(props: {
  accounts: Account[];
  run: Run | null;
  nowMs: number;
  onResume?: () => void;
}): ReactElement | null {
  const { accounts, run, nowMs } = props;
  const onResume = props.onResume;

  const limited: LimitedAccount[] = accounts
    .flatMap((account): LimitedAccount[] => {
      const until = account.limit_until;
      if (account.state !== 'connected' || until === null) {
        return [];
      }
      const untilMs = Date.parse(until);
      return untilMs > nowMs ? [{ label: account.label, until, untilMs }] : [];
    })
    .sort((a, b) => a.untilMs - b.untilMs);

  const pausedForLimit = run !== null && run.pause_reason === 'limit';
  if (limited.length === 0 && !pausedForLimit) {
    return null;
  }

  const first = limited[0];
  const text =
    first !== undefined
      ? `Usage limit reached on ${first.label}. Resets at ${formatClock(first.until)}.`
      : 'Usage limit reached. You can resume now.';

  return (
    <Banner tone="sun" testid="banner-limit">
      {text}
      {pausedForLimit && onResume !== undefined ? (
        <button
          type="button"
          className="btn btn-primary"
          data-testid="banner-limit-resume"
          disabled={limited.length > 0}
          onClick={() => onResume()}
        >
          Resume
        </button>
      ) : null}
    </Banner>
  );
}
