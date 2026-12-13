// Reference implementation of sanitizeNote (memory-spec.md section 2). Zero dependencies.
export const NOTE_MAX = 300;
export function sanitizeNote(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.normalize('NFKC');                                                                 // 1
  s = s.replace(/(```|~~~)[\s\S]*?\1/g, ' ').replace(/(```|~~~)[\s\S]*$/, ' ').replace(/`+/g, ''); // 2 fences, unterminated fence, inline backticks
  s = s.replace(/\b(?:https?|ftps?|file|ssh|git|wss?|data|javascript|vbscript|mailto):[^\s<>"']*/gi, ' ')
       .replace(/\bwww\.[^\s<>"']+/gi, ' ');                                                  // 3 URLs
  s = s.replace(/<\/?[A-Za-z][^>]*>/g, ' ').replace(/[<>]/g, '').replace(/\{\{|\}\}/g, '');       // 4 tags, angle brackets, placeholders
  s = s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, ''); // 5 control, zero-width, bidi
  s = s.replace(/\s+/g, ' ').trim();                                                              // 6
  s = s.replace(/^(?:[#>*+\-]+\s*)+/, '').replace(/^(?:system|assistant|human|user|developer)\s*:\s*/i, ''); // 7 markers and role prefixes
  const cps = Array.from(s);
  if (cps.length > NOTE_MAX) s = cps.slice(0, NOTE_MAX - 3).join('').trimEnd() + '...';          // 8
  if (Array.from(s).length < 3 || !/[\p{L}\p{N}]/u.test(s)) return null;                         // 9
  return s;
}
export const NOTE_LINE = /^- #(\d+) (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z) (s_[0-9a-hjkmnp-tv-z]{8}) (r-[0-9a-hjkmnp-tv-z]{6}\.t[1-9][0-9]*|-) :: (.+)$/;
export function parseNotes(fileText) {
  const out = [];
  for (const line of fileText.split('\n')) {
    const m = NOTE_LINE.exec(line);
    if (m) out.push({ seq: Number(m[1]), session_id: m[3], task_id: m[4] === '-' ? null : m[4], text: m[5], created_at: Date.parse(m[2]) });
  }
  return out;
}
export function readSliceText(fileText, n) {
  const all = parseNotes(fileText); const notes = n <= 0 ? [] : all.slice(-n);
  return notes.length ? notes.map((x) => `- [${x.session_id}] ${x.text}`).join('\n') : '(none)';
}
