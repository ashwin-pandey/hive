import { describe, it, expect } from 'vitest';
import { planStage } from '../../src/plan-stage';

const review = (gaps: string[], ok = gaps.length === 0) => ({ gaps, ok });
describe('planStage', () => {
  it.each([
    ['no candidate, a rejected plan exists', { files: [], review: null, latest_plan: true }, { action: 'start', kind: 'plan_revise' }],
    ['no candidate, no plan yet', { files: [], review: null, latest_plan: false }, { action: 'start', kind: 'planner' }],
    ['stale markers without candidate still start the planner', { files: ['review.json', 'revised.flag', 'kind-s_00000001'], review: review([]), latest_plan: false }, { action: 'start', kind: 'planner' }],
    ['candidate without review and without revision', { files: ['candidate.json'], review: null, latest_plan: false }, { action: 'start', kind: 'plan_review' }],
    ['candidate, review with gaps, not revised', { files: ['candidate.json', 'review.json'], review: review(['t2: weak']), latest_plan: false }, { action: 'start', kind: 'plan_revise' }],
    ['candidate, review without gaps, not revised', { files: ['candidate.json', 'review.json'], review: review([]), latest_plan: false }, { action: 'ready' }],
    ['candidate, skipped review (gaps empty)', { files: ['candidate.json', 'review.json'], review: { gaps: [], ok: true, skipped: true }, latest_plan: true }, { action: 'ready' }],
    ['candidate revised (review has gaps but revised.flag exists)', { files: ['candidate.json', 'review.json', 'revised.flag'], review: review(['x']), latest_plan: false }, { action: 'ready' }],
    ['candidate revised without a review file', { files: ['candidate.json', 'revised.flag'], review: null, latest_plan: false }, { action: 'ready' }],
  ])('%s', (_name, input, expected) => {
    expect(planStage(input as never)).toEqual(expected);
  });
  it('a review.json file that could not be parsed counts as no gaps', () => {
    expect(planStage({ files: ['candidate.json', 'review.json'], review: null, latest_plan: false })).toEqual({ action: 'ready' });
  });
});
