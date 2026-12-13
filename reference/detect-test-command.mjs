// Reference implementation of detectTestCommand (see foundation/prompt-spec.md). Zero dependencies.
export const NO_TEST_ERROR = 'No test command found. Looked for: package.json scripts.test, Python tests with a pytest marker, go.mod with *_test.go files, a Makefile. Set the repository test command (repo_policy.test_argv) or the fast_test setting and start the run again.';

/** files: repo-relative paths with '/' separators; packageJson: parsed root package.json or null.
 *  Returns { ok: true, argv, source } or { ok: false, error }. */
export function detectTestCommand(files, packageJson) {
  const root = new Set(files.filter((f) => !f.includes('/')));
  // 1. JavaScript / TypeScript
  const script = packageJson && packageJson.scripts && packageJson.scripts.test;
  if (typeof script === 'string' && script.trim() !== '' && !/no test specified/i.test(script)) {
    const pm = typeof packageJson.packageManager === 'string' ? packageJson.packageManager.split('@')[0] : '';
    const manager = ['pnpm', 'yarn', 'npm'].includes(pm) ? pm
      : root.has('pnpm-lock.yaml') ? 'pnpm' : root.has('yarn.lock') ? 'yarn' : 'npm';
    return { ok: true, argv: [manager, 'test'], source: 'package.json scripts.test' };
  }
  // 2. Python
  const pyMarkers = ['pytest.ini', 'conftest.py', 'pyproject.toml', 'setup.cfg', 'tox.ini', 'requirements.txt', 'setup.py'];
  const pyTest = /(^|\/)(test_[^/]+|[^/]+_test)\.py$|(^|\/)tests?\/.*\.py$/;
  if (pyMarkers.some((m) => root.has(m)) && files.some((f) => pyTest.test(f))) return { ok: true, argv: ['python', '-m', 'pytest', '-q'], source: 'pytest' };
  // 3. Go
  if (root.has('go.mod') && files.some((f) => f.endsWith('_test.go'))) return { ok: true, argv: ['go', 'test', './...'], source: 'go' };
  // 4. Makefile (target not verifiable from file names)
  if (['Makefile', 'makefile', 'GNUmakefile'].some((m) => root.has(m))) return { ok: true, argv: ['make', 'test'], source: 'Makefile' };
  return { ok: false, error: NO_TEST_ERROR };
}
