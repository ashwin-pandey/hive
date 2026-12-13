import { PolicyError } from './policy-error';

/**
 * Throws PolicyError if the glob is unsafe or unsupported. Returns nothing otherwise.
 * Rules are applied in order; the first matching rule decides the error code.
 */
export function checkGlob(glob: string): void {
  // 1. Empty or longer than 200 characters.
  if (glob === '' || glob.length > 200) {
    throw new PolicyError('unsafe_glob', glob);
  }
  // 2. Absolute, home-relative, negated, or ./-prefixed.
  if (/^[/!~]/.test(glob) || glob.startsWith('./')) {
    throw new PolicyError('unsafe_glob', glob);
  }
  // 3. Backslash or control character (0-31, including newline and tab).
  if (/[\\\u0000-\u001f]/.test(glob)) {
    throw new PolicyError('unsafe_glob', glob);
  }
  // 4. A path segment equal to "..".
  if (glob.split('/').includes('..')) {
    throw new PolicyError('unsafe_glob', glob);
  }
  // 5. Extglob opener.
  if (/[@!+?*]\(/.test(glob)) {
    throw new PolicyError('unsupported_glob', glob);
  }
}
