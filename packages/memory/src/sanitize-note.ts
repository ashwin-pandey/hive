// Port of reference/sanitize-note-reference.mjs (memory-spec.md section 2).
// Removes code, links, markup and hidden characters from one note and caps it at 300 code points.
// Never throws. The prompts label every note as untrusted; this only removes channels.

const NOTE_MAX = 300;

export function sanitizeNote(raw: string): string | null {
  if (typeof raw !== 'string') return null;

  // 1. Fold full-width and compatibility characters so a URL cannot hide behind them.
  let s = raw.normalize('NFKC');

  // 2. Code: fenced blocks, unterminated fence to the end, then stray backticks.
  s = s
    .replace(/(```|~~~)[\s\S]*?\1/g, ' ')
    .replace(/(```|~~~)[\s\S]*$/, ' ')
    .replace(/`+/g, '');

  // 3. URLs.
  s = s
    .replace(/\b(?:https?|ftps?|file|ssh|git|wss?|data|javascript|vbscript|mailto):[^\s<>"']*/gi, ' ')
    .replace(/\bwww\.[^\s<>"']+/gi, ' ');

  // 4. Markup: tags, then any remaining angle brackets, then template placeholders.
  s = s
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\{\{|\}\}/g, '');

  // 5. Control, zero-width and bidirectional-override characters.
  s = s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/g, '');

  // 6. Collapse whitespace.
  s = s.replace(/\s+/g, ' ').trim();

  // 7. Leading markdown markers, then one leading role prefix.
  s = s
    .replace(/^(?:[#>*+-]+\s*)+/, '')
    .replace(/^(?:system|assistant|human|user|developer)\s*:\s*/i, '');

  // 8. Truncate to 300 code points (keep 297, add "...").
  const cps = Array.from(s);
  if (cps.length > NOTE_MAX) {
    s = cps.slice(0, NOTE_MAX - 3).join('').trimEnd() + '...';
  }

  // 9. Too short, or no letter or digit: nothing worth storing.
  if (Array.from(s).length < 3 || !/[\p{L}\p{N}]/u.test(s)) return null;
  return s;
}
