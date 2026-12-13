// Flat ESLint config. Import boundaries follow docs/foundation/dependencies.md:
// contract <- core <- store, git, exit, policy, memory, usage, adapters <- engine <- api <- web
import tseslint from 'typescript-eslint';

const ALLOWED_WORKSPACE = {
  contract: [],
  core: ['contract'],
  store: ['contract', 'core'],
  git: ['contract', 'core'],
  exit: ['contract', 'core'],
  policy: ['contract', 'core'],
  memory: ['contract', 'core'],
  usage: ['contract', 'core'],
  adapters: ['contract', 'core', 'policy'],
  engine: ['contract', 'core', 'store', 'git', 'exit', 'policy', 'memory', 'usage', 'adapters'],
  api: ['contract', 'core', 'store', 'engine'],
  web: ['contract'],
};
const ALLOWED_BUILTINS = {
  contract: [],
  core: [],
  store: ['node:fs', 'node:path'],
  git: ['node:path'],
  exit: ['node:fs', 'node:path'],
  policy: ['node:path'],
  memory: ['node:path'],
  usage: [],
  adapters: ['node:child_process', 'node:path', 'node:readline'],
  engine: ['node:fs', 'node:path', 'node:child_process', 'node:os', 'node:crypto'],
  api: ['node:crypto', 'node:path', 'node:fs', 'node:http'],
  web: [],
};
const BARE_BUILTINS = ['assert', 'buffer', 'child_process', 'crypto', 'events', 'fs', 'http', 'https', 'net', 'os', 'path', 'process', 'readline', 'stream', 'url', 'util', 'worker_threads', 'zlib'];
const where = (name) => (name === 'api' || name === 'web' ? 'apps/' + name : 'packages/' + name);

function importRule(name, builtins = ALLOWED_BUILTINS[name]) {
  const forbidden = Object.keys(ALLOWED_WORKSPACE).filter((n) => n !== name && !ALLOWED_WORKSPACE[name].includes(n));
  const patterns = [];
  if (forbidden.length > 0) {
    patterns.push({
      group: forbidden.flatMap((n) => ['@orch/' + n, '@orch/' + n + '/*']),
      message: name + ' must not import these workspace packages (import direction).',
    });
  }
  patterns.push({
    group: ['node:*', ...BARE_BUILTINS, ...BARE_BUILTINS.map((b) => b + '/*'), ...builtins.map((b) => '!' + b)],
    message: 'Node built-ins are restricted here; use the node: prefix and only the built-ins this package may use.',
  });
  if (name === 'web') {
    patterns.push({ group: ['@orch/contract', '@orch/contract/*'], allowTypeImports: true, message: 'web may import types from contract only.' });
  }
  return ['error', { patterns }];
}

const perPackage = Object.keys(ALLOWED_WORKSPACE).map((name) => ({
  files: [where(name) + '/src/**/*.ts', where(name) + '/src/**/*.tsx'],
  rules: { '@typescript-eslint/no-restricted-imports': importRule(name) },
}));

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/*.d.ts', 'reference/**', 'tools/**', 'tasks/**', 'docs/**'] },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaVersion: 'latest', sourceType: 'module' } },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['**/src/**/*.ts', '**/src/**/*.tsx'],
    rules: { 'no-restricted-syntax': ['error', { selector: 'ExportDefaultDeclaration', message: 'No default exports.' }] },
  },
  ...perPackage,
  {
    // git: only the executors under src/exec may spawn processes and touch the file system.
    files: ['packages/git/src/exec/**/*.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': importRule('git', ['node:path', 'node:child_process', 'node:fs']) },
  },
  {
    // core is pure: no clock, no randomness.
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-properties': ['error',
        { object: 'Date', property: 'now', message: 'Inject Clock instead.' },
        { object: 'Math', property: 'random', message: 'Inject Rng instead.' },
        { object: 'performance', property: 'now', message: 'Inject Clock.mono instead.' },
      ],
    },
  },
  {
    // tests may read fixtures and use any built-in.
    files: ['**/test/**/*.ts', '**/test/**/*.tsx'],
    rules: { '@typescript-eslint/no-restricted-imports': 'off', 'no-restricted-properties': 'off', '@typescript-eslint/no-explicit-any': 'off' },
  },
];
