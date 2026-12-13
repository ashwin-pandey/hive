import type { EventRow } from '../../src/api/types';

/** Builds an EventRow with sensible defaults: id 41, run r-4kx9m2, ts 2026-12-13T09:21:00.000Z, empty payload. */
export function makeEvent(over: Partial<EventRow> & { kind: EventRow['kind'] }): EventRow {
  return { id: 41, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: '2026-12-13T09:21:00.000Z', payload: {}, ...over };
}
