/**
 * Build the `col = ?, col = ?` part of an SQL UPDATE from a patch object.
 *
 * Pure: no I/O, no SQL execution. Column names are checked against `allowed` and
 * every value is returned as a bound parameter, never concatenated into the SQL.
 */
export function buildSetClause(
  patch: Record<string, unknown>,
  allowed: readonly string[],
  jsonColumns: readonly string[] = [],
): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (!allowed.includes(key)) {
      throw new Error('unknown column: ' + key);
    }

    clauses.push(key + ' = ?');
    params.push(convertValue(key, value, jsonColumns));
  }

  return { sql: clauses.join(', '), params };
}

function convertValue(key: string, value: unknown, jsonColumns: readonly string[]): unknown {
  if (value === null) return null;
  if (jsonColumns.includes(key)) return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value;
}
