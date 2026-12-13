const ANSI_CSI = /\u001b\[[0-9;?]*[ -\/]*[@-~]/g;
const ANSI_OSC = /\u001b\][^\u0007\u001b]*(\u0007|\u001b\\)/g;
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/**
 * Cleans raw command output and keeps only its end: the last `maxLines`
 * lines, then the last `maxBytes` UTF-8 bytes.
 */
export function tailOutput(text: string, maxLines = 200, maxBytes = 65536): string {
  // 1. Normalize line endings.
  let s = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // 2. Strip ANSI CSI and OSC sequences, then control characters (keep \n and \t).
  s = s.replace(ANSI_CSI, '').replace(ANSI_OSC, '').replace(CONTROL_CHARS, '');

  // 3. Remove trailing newlines.
  s = s.replace(/\n+$/, '');
  if (s === '') return '';

  // 4. Keep the last maxLines lines.
  const lines = s.split('\n');
  if (lines.length > maxLines) {
    s = lines.slice(Math.max(0, lines.length - maxLines)).join('\n');
  }

  // 5. Keep the last maxBytes UTF-8 bytes, if needed.
  const bytes = new TextEncoder().encode(s);
  if (bytes.length > maxBytes) {
    const cut = bytes.length - maxBytes;
    let kept = new TextDecoder().decode(bytes.subarray(cut));
    // Drop leading U+FFFD left by a split multi-byte character.
    kept = kept.replace(/^�+/, '');
    // If the cut landed inside a line, drop that partial line.
    const atLineStart = bytes[cut - 1] === 0x0a;
    if (!atLineStart) {
      const nl = kept.indexOf('\n');
      if (nl !== -1) kept = kept.slice(nl + 1);
    }
    s = kept;
  }

  // 6. Return the result.
  return s;
}
