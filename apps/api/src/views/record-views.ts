import type { CheckResult, EventRow, Finding, MemoryNote, Session } from '@orch/core/types';

// Same conversion as util/iso-fields withIso: copies the row and replaces each listed epoch-ms key
// with its ISO string; null and other non-number values are kept as they are.
function withIsoLocal<T extends object>(row: T, keys: ReadonlyArray<keyof T>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const k of keys) {
    const v = row[k];
    if (typeof v === 'number') out[k as string] = new Date(v).toISOString();
  }
  return out;
}

export const toApiSession = (s: Session): Record<string, unknown> => withIsoLocal(s, ['started_at', 'ended_at']);
export const toApiCheck = (c: CheckResult): Record<string, unknown> => withIsoLocal(c, ['created_at']);
export const toApiFinding = (f: Finding): Record<string, unknown> => withIsoLocal(f, ['created_at']);
export const toApiNote = (n: MemoryNote): Record<string, unknown> => withIsoLocal(n, ['created_at']);
export function toApiEvent(e: EventRow): Record<string, unknown> {
  return {
    id: e.id,
    run_id: e.run_id,
    task_id: e.task_id,
    session_id: e.session_id,
    ts: new Date(e.ts).toISOString(),
    kind: e.kind,
    payload: e.payload,
  };
}
