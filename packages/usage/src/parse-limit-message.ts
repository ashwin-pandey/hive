import type { ParsedLimit } from '@orch/core/ports';
import { parseLimitLine } from './parse-limit-line';

// usage-spec.md section 1. Splits the text into lines and returns the first non-null parseLimitLine result.
// Never throws: a non-string input or a text with no limit line gives null.
export function parseLimitMessage(text: string): ParsedLimit | null {
  if (typeof text !== 'string') return null;
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseLimitLine(line);
    if (parsed !== null) return parsed;
  }
  return null;
}
