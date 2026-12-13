/**
 * Returns the parsed content of the last fenced `json` block in `text`, or null.
 * If the last block does not parse, returns null (earlier blocks are not used).
 */
export function extractFencedJson(text: string): unknown | null {
  const pattern = /```json\s*\n([\s\S]*?)\n```/g;
  let last: string | null = null;
  for (const match of text.matchAll(pattern)) {
    last = match[1] ?? null;
  }
  if (last === null) return null;
  try {
    const parsed: unknown = JSON.parse(last);
    return parsed ?? null;
  } catch {
    return null;
  }
}
