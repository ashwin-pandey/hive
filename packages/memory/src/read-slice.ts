import { parseNotes } from './parse-notes';

/**
 * Renders the last `n` notes of memory.md text as `- [<session_id>] <text>` lines,
 * oldest first, joined with `\n`. Returns `(none)` when no notes are kept. Never throws.
 */
export function readSliceText(fileText: string, n: number): string {
  try {
    const all = parseNotes(fileText);
    const notes = n <= 0 ? [] : all.slice(-n);
    if (notes.length === 0) return '(none)';
    return notes.map((note) => `- [${note.session_id}] ${note.text}`).join('\n');
  } catch {
    return '(none)';
  }
}
