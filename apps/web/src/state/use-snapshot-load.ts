import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../api/use-api';
import type { Api } from '../api/create-api';
import { loadSnapshot } from './load-snapshot';
import { useStore } from './use-store';
import type { SnapshotPatch } from './types';

export type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Tracks the screen-entry snapshot load. Re-runs `load` whenever `deps` change or `reload` is called.
 */
export function useSnapshotLoad(
  load: (api: Api) => Promise<SnapshotPatch>,
  deps: ReadonlyArray<unknown>,
): { status: LoadStatus; error: unknown; reload: () => void } {
  const api = useApi();
  const { state, dispatch } = useStore();
  const stateRef = useRef(state);
  stateRef.current = state;

  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    loadSnapshot({ getState: () => stateRef.current, dispatch }, () => load(api)).then(
      () => {
        if (!cancelled) setStatus('ready');
      },
      (err: unknown) => {
        if (cancelled) return;
        setError(err);
        setStatus('error');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [...deps, attempt, api]);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  return { status, error, reload };
}
