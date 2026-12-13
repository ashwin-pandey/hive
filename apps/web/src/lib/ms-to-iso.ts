export function msToIso(ms: number): string {
  return new Date(ms).toISOString();
}
