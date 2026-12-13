export function toIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function withIso<T extends object>(row: T, keys: ReadonlyArray<keyof T>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const k of keys) {
    const v = row[k];
    if (typeof v === 'number') out[k as string] = toIso(v);
  }
  return out;
}
