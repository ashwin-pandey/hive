// Generated from enums.json. Single source of truth for enumerations. Do not edit by hand.

export const RunState = ['planning', 'awaiting_approval', 'running', 'paused', 'finishing', 'done', 'failed', 'cancelled'] as const;
export type RunState = typeof RunState[number];

export const RunPauseReason = ['user', 'budget', 'limit', 'final_check_failed'] as const;
export type RunPauseReason = typeof RunPauseReason[number];

export const TaskState = ['blocked', 'ready', 'building', 'checking', 'qa', 'merging', 'merged', 'needs_you', 'skipped', 'cancelled'] as const;
export type TaskState = typeof TaskState[number];

export const TaskWaitReason = ['limit', 'waiting_slot', 'waiting_quota', 'waiting_qa', 'waiting_profile', 'merge_conflict'] as const;
export type TaskWaitReason = typeof TaskWaitReason[number];

export const NeedsYouReason = ['attempts_exhausted', 'infra_exhausted', 'conflicts_exhausted', 'blocked', 'needs_input', 'permission_blocked'] as const;
export type NeedsYouReason = typeof NeedsYouReason[number];

export const SessionState = ['starting', 'running', 'ended', 'closed'] as const;
export type SessionState = typeof SessionState[number];

export const SessionOutcome = ['done', 'incomplete', 'failed', 'limit_hit', 'crashed', 'permission_blocked'] as const;
export type SessionOutcome = typeof SessionOutcome[number];

export const SessionExitReason = ['exited', 'timeout', 'signal', 'spawn_failed', 'reaped', 'killed_cancel', 'killed_skip', 'killed_run_cancel'] as const;
export type SessionExitReason = typeof SessionExitReason[number];

export const ResultStatus = ['done', 'blocked', 'needs_input'] as const;
export type ResultStatus = typeof ResultStatus[number];

export const Role = ['planner', 'builder', 'qa'] as const;
export type Role = typeof Role[number];

/** Claude Code accepts these aliases. Other providers take their own model ids (see isModelForProvider). */
export const CLAUDE_MODELS = ['sonnet', 'haiku', 'opus'] as const;
/** A model name as the provider's CLI takes it: an alias for Claude, a model id for the others. */
export type ModelAlias = string;
export const MODEL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;
export function isModelForProvider(provider: Provider, model: string): boolean {
  if (provider === 'claude_code' || provider === 'fake') return (CLAUDE_MODELS as readonly string[]).includes(model);
  return MODEL_ID_PATTERN.test(model);
}

export const Preset = ['strict', 'standard'] as const;
export type Preset = typeof Preset[number];

export const Provider = ['claude_code', 'antigravity', 'codex', 'fake'] as const;
export type Provider = typeof Provider[number];

export const EventKind = ['run.created', 'run.state_changed', 'plan.saved', 'plan.approved', 'task.state_changed', 'task.wait_changed', 'session.state_changed', 'check.recorded', 'qa.verdict', 'finding.recorded', 'merge.result', 'memory.note_added', 'limit.hit', 'usage.updated', 'budget.exhausted', 'tick.gap', 'setting.changed', 'account.changed', 'profile.changed', 'error'] as const;
export type EventKind = typeof EventKind[number];

export const FindingSeverity = ['info', 'low', 'medium', 'high'] as const;
export type FindingSeverity = typeof FindingSeverity[number];

export const VerdictValue = ['pass', 'fail'] as const;
export type VerdictValue = typeof VerdictValue[number];

export const CheckStatus = ['pass', 'fail', 'error', 'timeout', 'skipped'] as const;
export type CheckStatus = typeof CheckStatus[number];

export const CheckKind = ['scope', 'protected', 'empty_diff', 'contract', 'fast_test', 'final'] as const;
export type CheckKind = typeof CheckKind[number];

export const RateStatus = ['allowed', 'allowed_warning', 'rejected'] as const;
export type RateStatus = typeof RateStatus[number];

export const AccountState = ['connected', 'disconnected', 'disabled'] as const;
export type AccountState = typeof AccountState[number];

export const ProfileState = ['active', 'disabled'] as const;
export type ProfileState = typeof ProfileState[number];

export const ProjectKind = ['existing'] as const;
export type ProjectKind = typeof ProjectKind[number];

export const SettingKey = ['disallowed_models', 'global_max_parallel', 'pause_run_on_limit', 'run_budget_base', 'run_budget_per_task', 'park_threshold', 'memory_last_n', 'retention_days', 'fast_test', 'git_user_name', 'git_user_email'] as const;
export type SettingKey = typeof SettingKey[number];

export const ID_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';
export const RUN_ID_PATTERN = /^r-[0-9a-hjkmnp-tv-z]{6}$/;
export const TASK_ID_PATTERN = /^r-[0-9a-hjkmnp-tv-z]{6}\.t[1-9][0-9]*$/;
export const SESSION_ID_PATTERN = /^s_[0-9a-hjkmnp-tv-z]{8}$/;
export const ACCOUNT_ID_PATTERN = /^a_[0-9a-hjkmnp-tv-z]{6}$/;
export const PROFILE_ID_PATTERN = /^pf_[0-9a-hjkmnp-tv-z]{6}$/;
export const PLAN_ID_PATTERN = /^r-[0-9a-hjkmnp-tv-z]{6}\.v[1-9][0-9]*$/;
