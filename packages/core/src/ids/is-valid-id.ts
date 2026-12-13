import {
  ACCOUNT_ID_PATTERN,
  PLAN_ID_PATTERN,
  PROFILE_ID_PATTERN,
  RUN_ID_PATTERN,
  SESSION_ID_PATTERN,
  TASK_ID_PATTERN,
} from '../enums';

export type IdKind = 'run' | 'task' | 'session' | 'account' | 'profile' | 'plan';

const ID_PATTERNS: Record<IdKind, RegExp> = {
  run: RUN_ID_PATTERN,
  task: TASK_ID_PATTERN,
  session: SESSION_ID_PATTERN,
  account: ACCOUNT_ID_PATTERN,
  profile: PROFILE_ID_PATTERN,
  plan: PLAN_ID_PATTERN,
};

/** True only when `value` is a string matching the pattern for `kind`. Never throws. */
export function isValidId(kind: IdKind, value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return ID_PATTERNS[kind].test(value);
}
