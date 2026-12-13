import type { EventRow } from '../api/types';
import type { AppState } from './types';
import { runCreated } from './rules/run-created';
import { runStateChanged } from './rules/run-state-changed';
import { planSaved } from './rules/plan-saved';
import { planApproved } from './rules/plan-approved';
import { taskStateChanged } from './rules/task-state-changed';
import { taskWaitChanged } from './rules/task-wait-changed';
import { sessionStateChanged } from './rules/session-state-changed';
import { checkRecorded } from './rules/check-recorded';
import { qaVerdict } from './rules/qa-verdict';
import { findingRecorded } from './rules/finding-recorded';
import { mergeResult } from './rules/merge-result';
import { memoryNoteAdded } from './rules/memory-note-added';
import { limitHit } from './rules/limit-hit';
import { usageUpdated } from './rules/usage-updated';
import { budgetExhausted } from './rules/budget-exhausted';
import { tickGap } from './rules/tick-gap';
import { settingChanged } from './rules/setting-changed';
import { accountChanged } from './rules/account-changed';
import { profileChanged } from './rules/profile-changed';
import { errorEvent } from './rules/error-event';

export function applyEvent(state: AppState, event: EventRow): AppState {
  switch (event.kind) {
    case 'run.created':
      return runCreated(state, event);
    case 'run.state_changed':
      return runStateChanged(state, event);
    case 'plan.saved':
      return planSaved(state, event);
    case 'plan.approved':
      return planApproved(state, event);
    case 'task.state_changed':
      return taskStateChanged(state, event);
    case 'task.wait_changed':
      return taskWaitChanged(state, event);
    case 'session.state_changed':
      return sessionStateChanged(state, event);
    case 'check.recorded':
      return checkRecorded(state, event);
    case 'qa.verdict':
      return qaVerdict(state, event);
    case 'finding.recorded':
      return findingRecorded(state, event);
    case 'merge.result':
      return mergeResult(state, event);
    case 'memory.note_added':
      return memoryNoteAdded(state, event);
    case 'limit.hit':
      return limitHit(state, event);
    case 'usage.updated':
      return usageUpdated(state, event);
    case 'budget.exhausted':
      return budgetExhausted(state, event);
    case 'tick.gap':
      return tickGap(state, event);
    case 'setting.changed':
      return settingChanged(state, event);
    case 'account.changed':
      return accountChanged(state, event);
    case 'profile.changed':
      return profileChanged(state, event);
    case 'error':
      return errorEvent(state, event);
    default:
      return state;
  }
}
