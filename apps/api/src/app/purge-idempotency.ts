import type { ApiDeps } from '../api-deps';

/**
 * Deletes idempotency rows older than config.retention.idempotency_hours (auth-spec.md section 7).
 * A row exactly at the boundary is kept. Returns the number of deleted rows.
 */
export function purgeIdempotency(deps: Pick<ApiDeps, 'db' | 'clock' | 'config'>): number {
  const before = deps.clock.now() - deps.config.retention.idempotency_hours * 3600000;
  return deps.db.tx((t) => t.deleteIdempotencyBefore(before));
}
