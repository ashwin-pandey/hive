import type { Action, AppState, SnapshotPatch } from './types';

/**
 * Loads a snapshot for a screen. `lastEventId` is captured before the request starts so that
 * events arriving while the request is in flight are replayed on top of the response.
 * If `load` throws, nothing is dispatched and the error propagates.
 */
export async function loadSnapshot(
  deps: { getState: () => AppState; dispatch: (action: Action) => void },
  load: () => Promise<SnapshotPatch>,
): Promise<void> {
  const startedAtEventId = deps.getState().lastEventId;
  const patch = await load();
  deps.dispatch({ type: 'snapshot', patch, startedAtEventId });
}
