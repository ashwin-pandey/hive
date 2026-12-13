import picomatch from 'picomatch';

const GLOB_CHARS = /[*?[\]{}()!]/;
const EXTENSION_GLOB = /^\*\.[A-Za-z0-9]+$/;

function isGlob(s: string): boolean {
  return GLOB_CHARS.test(s);
}

/** Leading `/`-separated segments that contain no glob character. */
function staticPrefix(pattern: string): string[] {
  const prefix: string[] = [];
  for (const segment of pattern.split('/')) {
    if (isGlob(segment)) break;
    prefix.push(segment);
  }
  return prefix;
}

function lastSegment(pattern: string): string {
  const segments = pattern.split('/');
  return segments[segments.length - 1] ?? pattern;
}

/**
 * Conservative test for whether two scope globs could match a common file.
 * May report an overlap that does not exist, but never misses a real one.
 * Symmetric: globsOverlap(a, b) === globsOverlap(b, a).
 */
export function globsOverlap(a: string, b: string): boolean {
  // 1. Identical strings always overlap.
  if (a === b) return true;

  const aIsGlob = isGlob(a);
  const bIsGlob = isGlob(b);

  // 3. Two literal paths that differ never overlap.
  if (!aIsGlob && !bIsGlob) return false;

  // 4. A literal against a pattern: does the pattern match the literal?
  if (!aIsGlob) return picomatch(b, { dot: true })(a);
  if (!bIsGlob) return picomatch(a, { dot: true })(b);

  // 5. Two patterns whose static prefixes diverge cannot share a file.
  const prefixA = staticPrefix(a);
  const prefixB = staticPrefix(b);
  const shared = Math.min(prefixA.length, prefixB.length);
  for (let i = 0; i < shared; i++) {
    if (prefixA[i] !== prefixB[i]) return false;
  }

  // 6. Two patterns ending in different file extensions cannot share a file.
  const lastA = lastSegment(a);
  const lastB = lastSegment(b);
  if (EXTENSION_GLOB.test(lastA) && EXTENSION_GLOB.test(lastB) && lastA !== lastB) {
    return false;
  }

  // 7. Otherwise, conservatively assume overlap.
  return true;
}
