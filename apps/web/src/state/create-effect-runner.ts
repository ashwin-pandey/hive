import type { Action, AppState, PendingFetch, SnapshotPatch } from './types';

export interface EffectRunnerDeps {
  getState: () => AppState;
  dispatch: (action: Action) => void;
  fetchKey: (key: PendingFetch) => Promise<SnapshotPatch>;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  debounceMs?: number;
  maxConcurrent?: number;
}

export interface EffectRunner {
  notify(): void;
  dispose(): void;
}

function keyId(key: PendingFetch): string {
  return key.kind + ':' + ('id' in key ? key.id : '');
}

export function createEffectRunner(deps: EffectRunnerDeps): EffectRunner {
  let timer: unknown = null;
  let scheduled = false;
  let disposed = false;
  const inFlight = new Set<string>();

  function start(key: PendingFetch): void {
    const id = keyId(key);
    inFlight.add(id);
    const startedAtEventId = deps.getState().lastEventId;
    let request: Promise<SnapshotPatch>;
    try {
      request = deps.fetchKey(key);
    } catch (err) {
      request = Promise.reject(err);
    }
    void request
      .then(
        (patch) => {
          deps.dispatch({ type: 'snapshot', patch, startedAtEventId });
        },
        () => undefined,
      )
      .then(() => {
        deps.dispatch({ type: 'pending_done', key });
        inFlight.delete(id);
        if (!disposed) drain();
      });
  }

  function drain(): void {
    timer = null;
    scheduled = false;
    if (disposed) return;
    let free = (deps.maxConcurrent ?? 4) - inFlight.size;
    for (const key of deps.getState().pending) {
      if (free <= 0) break;
      if (inFlight.has(keyId(key))) continue;
      start(key);
      free -= 1;
    }
  }

  return {
    notify() {
      if (disposed || scheduled) return;
      const hasNew = deps.getState().pending.some((k) => !inFlight.has(keyId(k)));
      if (!hasNew) return;
      scheduled = true;
      timer = deps.setTimer(drain, deps.debounceMs ?? 300);
    },
    dispose() {
      disposed = true;
      if (scheduled) {
        deps.clearTimer(timer);
        timer = null;
        scheduled = false;
      }
    },
  };
}
