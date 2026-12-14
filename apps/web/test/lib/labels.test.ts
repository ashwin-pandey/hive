import { describe, expect, it } from 'vitest';
import { waitChipText } from '../../src/lib/wait-chip-text';
import { needsYouText } from '../../src/lib/needs-you-text';
import { checkBadge } from '../../src/lib/check-badge';

describe('waitChipText', () => {
  it('maps every wait reason', () => {
    expect(waitChipText('limit')).toBe('Waiting for usage limit reset');
    expect(waitChipText('waiting_slot')).toBe('Waiting for a free slot');
    expect(waitChipText('waiting_quota')).toBe('Waiting for quota');
    expect(waitChipText('waiting_qa')).toBe('Waiting for QA');
    expect(waitChipText('waiting_profile')).toBe('Waiting for a profile');
    expect(waitChipText('merge_conflict')).toBe('Merge conflict, rebuilding');
  });
});

describe('needsYouText', () => {
  it('maps every needs-you reason', () => {
    expect(needsYouText('attempts_exhausted')).toBe('Out of attempts');
    expect(needsYouText('infra_exhausted')).toBe('Out of retries after infrastructure errors');
    expect(needsYouText('conflicts_exhausted')).toBe('Could not resolve merge conflicts');
    expect(needsYouText('blocked')).toBe('The agent reported it is blocked');
    expect(needsYouText('needs_input')).toBe('The agent needs your input');
    expect(needsYouText('permission_blocked')).toBe('A needed action was blocked by the permission preset');
  });
});

describe('checkBadge', () => {
  it('maps every check status to a tone and a label', () => {
    expect(checkBadge('pass')).toEqual({ tone: 'leaf', label: 'Pass' });
    expect(checkBadge('fail')).toEqual({ tone: 'rust', label: 'Fail' });
    expect(checkBadge('error')).toEqual({ tone: 'rust', label: 'Error' });
    expect(checkBadge('timeout')).toEqual({ tone: 'sun', label: 'Timeout' });
    expect(checkBadge('skipped')).toEqual({ tone: 'muted', label: 'Skipped' });
  });
});
