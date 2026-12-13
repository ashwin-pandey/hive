import { applyEvent } from './apply-event';
import type { Action, AppState } from './types';

export function applySnapshot(state: AppState, action: Extract<Action, { type: 'snapshot' }>): AppState {
  const { patch, startedAtEventId } = action;
  let s: AppState = { ...state };

  if ('runs' in patch && patch.runs) s.runs = { ...state.runs, ...patch.runs };
  if ('tasks' in patch && patch.tasks) s.tasks = { ...state.tasks, ...patch.tasks };
  if ('tasksLoaded' in patch && patch.tasksLoaded) s.tasksLoaded = { ...state.tasksLoaded, ...patch.tasksLoaded };
  if ('sessions' in patch && patch.sessions) s.sessions = { ...state.sessions, ...patch.sessions };
  if ('checks' in patch && patch.checks) s.checks = { ...state.checks, ...patch.checks };
  if ('findings' in patch && patch.findings) s.findings = { ...state.findings, ...patch.findings };
  if ('memory' in patch && patch.memory) s.memory = { ...state.memory, ...patch.memory };
  if ('plans' in patch && patch.plans) s.plans = { ...state.plans, ...patch.plans };
  if ('accounts' in patch && patch.accounts) s.accounts = { ...state.accounts, ...patch.accounts };
  if ('profiles' in patch && patch.profiles) s.profiles = { ...state.profiles, ...patch.profiles };

  if ('runOrder' in patch && patch.runOrder !== undefined) s.runOrder = patch.runOrder;
  if ('runsTotal' in patch && patch.runsTotal !== undefined) s.runsTotal = patch.runsTotal;
  if ('settings' in patch && patch.settings !== undefined) s.settings = patch.settings;
  if ('github' in patch && patch.github !== undefined) s.github = patch.github;

  if (s.lastEventId < startedAtEventId) s.lastEventId = startedAtEventId;

  const { ring, lastEventId } = s;
  for (const event of ring) {
    if (event.id > startedAtEventId) s = applyEvent(s, event);
  }
  return { ...s, ring, lastEventId };
}
