import type { AppState, PendingFetch } from './types';

function idOf(key: PendingFetch): string | undefined {
  return 'id' in key ? key.id : undefined;
}

function sameKey(a: PendingFetch, b: PendingFetch): boolean {
  return a.kind === b.kind && idOf(a) === idOf(b);
}

export function enqueue(state: AppState, ...keys: PendingFetch[]): AppState {
  const pending = [...state.pending];
  let added = false;
  for (const key of keys) {
    if (pending.some((existing) => sameKey(existing, key))) continue;
    pending.push(key);
    added = true;
  }
  if (!added) return state;
  return { ...state, pending };
}
