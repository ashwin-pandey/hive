import type { FindingSeverity } from '../api/types';
import type { Tone } from './tone';

const BADGES: Record<FindingSeverity, { tone: Tone; label: string }> = {
  high: { tone: 'rust', label: 'High' },
  medium: { tone: 'sun', label: 'Medium' },
  low: { tone: 'muted', label: 'Low' },
  info: { tone: 'muted', label: 'Info' },
};

export function severityBadge(severity: FindingSeverity): { tone: Tone; label: string } {
  const b = BADGES[severity];
  return { tone: b.tone, label: b.label };
}
