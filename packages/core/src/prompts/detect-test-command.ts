export const NO_TEST_ERROR =
  'No test command found. Looked for: package.json scripts.test, Python tests with a pytest marker, go.mod with *_test.go files, a Makefile. Set the repository test command (repo_policy.test_argv) or the fast_test setting and start the run again.';

type DetectResult =
  | { ok: true; argv: string[]; source: string }
  | { ok: false; error: string };

const PYTHON_MARKERS = [
  'pytest.ini',
  'conftest.py',
  'pyproject.toml',
  'setup.cfg',
  'tox.ini',
  'requirements.txt',
  'setup.py',
];
const PYTHON_TEST_FILE = /(^|\/)(test_[^/]+|[^/]+_test)\.py$|(^|\/)tests?\/.*\.py$/;
const PLACEHOLDER_TEST = /no test specified/i;
const PACKAGE_MANAGERS = ['pnpm', 'yarn', 'npm'];

export function detectTestCommand(files: string[], packageJson: object | null): DetectResult {
  const root = new Set(files.filter((f) => !f.includes('/')));

  // 1. JavaScript: a real package.json scripts.test.
  const pkg = (packageJson ?? {}) as Record<string, unknown>;
  const scripts = pkg.scripts as Record<string, unknown> | undefined;
  const testScript = scripts?.test;
  if (
    typeof testScript === 'string' &&
    testScript.trim() !== '' &&
    !PLACEHOLDER_TEST.test(testScript)
  ) {
    const declared = typeof pkg.packageManager === 'string' ? pkg.packageManager.split('@')[0] : '';
    let manager: string;
    if (PACKAGE_MANAGERS.includes(declared)) manager = declared;
    else if (root.has('pnpm-lock.yaml')) manager = 'pnpm';
    else if (root.has('yarn.lock')) manager = 'yarn';
    else manager = 'npm';
    return { ok: true, argv: [manager, 'test'], source: 'package.json scripts.test' };
  }

  // 2. Python: a root marker plus a test file.
  if (
    PYTHON_MARKERS.some((m) => root.has(m)) &&
    files.some((f) => PYTHON_TEST_FILE.test(f))
  ) {
    return { ok: true, argv: ['python', '-m', 'pytest', '-q'], source: 'pytest' };
  }

  // 3. Go: root go.mod plus a *_test.go file.
  if (root.has('go.mod') && files.some((f) => f.endsWith('_test.go'))) {
    return { ok: true, argv: ['go', 'test', './...'], source: 'go' };
  }

  // 4. Makefile at the root.
  if (root.has('Makefile') || root.has('makefile') || root.has('GNUmakefile')) {
    return { ok: true, argv: ['make', 'test'], source: 'Makefile' };
  }

  // 5. Nothing found.
  return { ok: false, error: NO_TEST_ERROR };
}
