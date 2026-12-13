/**
 * Converts a small glob into an anchored regular expression.
 *
 * - `**\/` matches zero or more leading directories.
 * - `**` matches anything, including `/`.
 * - `*` matches within one path segment.
 * - `?` matches one character that is not `/`.
 * - All other characters match literally.
 *
 * Pure: no imports, no flags, never throws. Callers validate globs first.
 */
export function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob.charAt(i);
    if (c === '*') {
      if (glob.charAt(i + 1) === '*') {
        if (glob.charAt(i + 2) === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp('^' + re + '$');
}
