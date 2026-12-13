import type { CheckStatus } from '../api/types';
import type { Tone } from './tone';

const CHECK_BADGE: Record<CheckStatus, { tone: Tone; label: string }> = {
  pass: { tone: 'leaf', label: 'Pass' },
  fail: { tone: 'rust', label: 'Fail' },
  error: { tone: 'rust', label: 'Error' },
  timeout: { tone: 'sun', label: 'Timeout' },
  skipped: { tone: 'muted', label: 'Skipped' },
};

export function checkBadge(status: CheckStatus): { tone: Tone; label: string } {
  return CHECK_BADGE[status];
}
