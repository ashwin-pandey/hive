import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Reads a response body from the web fixtures (apps/web/fixtures/<file>.json) by operationId; `nth` picks the nth response of that operation. */
export function fixtureBody(file: string, operationId: string, nth = 0): any {
  const doc = JSON.parse(readFileSync(resolve(process.cwd(), '../web/fixtures', file + '.json'), 'utf8'));
  const hits = doc.responses.filter((r: { operationId: string }) => r.operationId === operationId);
  if (hits.length <= nth) throw new Error('fixture ' + file + ' has no ' + operationId + ' #' + nth);
  return hits[nth].body;
}

export function msOf(iso: string | null): number | null {
  return iso === null ? null : Date.parse(iso);
}

/** Converts the listed ISO-string keys of an API object back to epoch ms (the database form). */
export function rowFromApi<T extends Record<string, any>>(api: T, isoKeys: string[]): Record<string, any> {
  const row: Record<string, any> = { ...api };
  for (const k of isoKeys) row[k] = msOf(api[k]);
  return row;
}

/** Reads packages/contract/schemas/examples/<name>.json (plan-valid-three, plan-invalid-cycle, ...). */
export function planExample(name: string): any {
  return JSON.parse(readFileSync(resolve(process.cwd(), '../../packages/contract/schemas/examples', name + '.json'), 'utf8'));
}
