import picomatch from 'picomatch';

/**
 * Compiles a list of glob patterns once and returns a matcher for
 * repo-relative, `/`-separated paths. An empty list never matches.
 */
export function compileGlobs(globs: string[]): (path: string) => boolean {
  const matchers = globs.map((glob) =>
    picomatch(glob, { dot: true, nocase: false, windows: false, nonegate: true }),
  );
  return (path: string) => matchers.some((m) => m(path));
}
