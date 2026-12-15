export interface StrictPreset {
  name: string;
  version: number;
  cli: { permission_mode: string; permission_prompts: string; setting_sources: string; fixed_flags: string[] };
  read_allow: string[];
  output_allow: string[];
  git_read_allow: string[];
  builder_merge_allow: string;
  static_deny_paths: string[];
  static_deny_bash: string[];
  never_allow_argv0: string[];
  reserved_probe_paths: string[];
  safe_arg_pattern: string;
  max_pattern_length: number;
  max_brace_expansions: number;
  max_brace_groups: number;
}

export interface PermissionGroup { id: string; label: string; description: string; rules: string[] }

/**
 * What the Standard preset adds on top of Strict, for builder and qa sessions, in groups the person can switch off in Settings.
 * Everything else of Strict (reads, scope-only edits, the deny lists, no git writes) is unchanged. Version 1 does not enforce
 * network limits, so an install can reach the package registry.
 */
export const PERMISSION_GROUPS: PermissionGroup[] = [
  { id: 'js_scripts', label: 'JavaScript test and build scripts', description: 'npm, pnpm and yarn: test, and run test, build, lint, typecheck or check.', rules: [
    'Bash(npm test*)', 'Bash(npm run test*)', 'Bash(npm run build*)', 'Bash(npm run lint*)', 'Bash(npm run typecheck*)', 'Bash(npm run check*)',
    'Bash(pnpm test*)', 'Bash(pnpm run test*)', 'Bash(pnpm run build*)', 'Bash(pnpm run lint*)', 'Bash(pnpm run typecheck*)', 'Bash(pnpm run check*)',
    'Bash(yarn test*)', 'Bash(yarn run test*)', 'Bash(yarn run build*)', 'Bash(yarn run lint*)', 'Bash(yarn run typecheck*)', 'Bash(yarn run check*)'] },
  { id: 'installs', label: 'Install from the lockfile', description: 'npm ci, pnpm or yarn install --frozen-lockfile, pip install -r requirements.txt. Reaches the package registry.', rules: [
    'Bash(npm ci)', 'Bash(pnpm install --frozen-lockfile)', 'Bash(yarn install --frozen-lockfile)', 'Bash(pip install -r requirements.txt)'] },
  { id: 'node_test', label: 'Node, Bun and Deno test runners', description: 'node --test, bun test, deno test.', rules: ['Bash(node --test*)', 'Bash(bun test*)', 'Bash(deno test*)'] },
  { id: 'python', label: 'Python tests', description: 'pytest, python -m pytest, python -m unittest.', rules: ['Bash(python -m pytest*)', 'Bash(pytest*)', 'Bash(python -m unittest*)'] },
  { id: 'go', label: 'Go test and build', description: 'go test, go build.', rules: ['Bash(go test*)', 'Bash(go build*)'] },
  { id: 'rust', label: 'Cargo test and build', description: 'cargo test, cargo build.', rules: ['Bash(cargo test*)', 'Bash(cargo build*)'] },
  { id: 'make', label: 'Make targets', description: 'make test, build, lint and check.', rules: ['Bash(make test*)', 'Bash(make build*)', 'Bash(make lint*)', 'Bash(make check*)', 'Bash(make test)', 'Bash(make build)'] },
  { id: 'inspect', label: 'Inspect files and git state', description: 'Read-only: git status, diff, log, show, ls-files, and grep, head, tail, wc, cat, echo. Builders often chain these with && or ;, and create folders with mkdir.', rules: [
    'Bash(git status*)', 'Bash(git diff*)', 'Bash(git log*)', 'Bash(git show*)', 'Bash(git ls-files*)',
    'Bash(grep *)', 'Bash(head *)', 'Bash(tail *)', 'Bash(wc *)', 'Bash(cat *)', 'Bash(echo *)', 'Bash(mkdir *)'] },
  { id: 'run_scripts', label: 'Run project scripts (broad)', description: 'node, python and make with any arguments, so a builder can run its own test files and quick checks, including inline code such as node -e. This can run any code, so it is as powerful as a shell. Switch it off for tighter control.', rules: [
    'Bash(node *)', 'Bash(python *)', 'Bash(python3 *)', 'Bash(make *)', 'Bash(npm run *)', 'Bash(pnpm run *)', 'Bash(yarn run *)'] },
  { id: 'look_around', label: 'Look around', description: 'ls and pwd.', rules: ['Bash(ls*)', 'Bash(pwd)'] },
];

/**
 * Denied under Standard when the broad run-scripts group is off: a read command must not become a file write that skips the task's scope.
 * With run-scripts on, node and python can write anywhere anyway, so the redirect rules would only make builders fail.
 */
export const STANDARD_EXTRA_DENY: string[] = ['Bash(* > *)', 'Bash(* >> *)', 'Bash(cat >*)', 'Bash(cat >>*)', 'Bash(echo >*)', 'Bash(tee *)', 'Bash(sed -i*)'];

export const STANDARD_EXTRA_ALLOW: string[] = PERMISSION_GROUPS.flatMap((g) => g.rules);

/** What the person chose in Settings: groups switched off, and extra allow rules of their own. */
export interface PermissionSettings { disabled_groups: string[]; custom: string[]; /** The permission setting a new run starts with when the person does not pick one. */ default_preset?: 'strict' | 'standard' }

export const STRICT_PRESET: StrictPreset = {
  name: 'strict',
  version: 1,
  cli: {
    permission_mode: 'dontAsk',
    permission_prompts: 'none',
    setting_sources: 'user',
    fixed_flags: ['--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--setting-sources', 'user', '--disable-slash-commands', '--strict-mcp-config'],
  },
  read_allow: ['Read(./**)'],
  output_allow: ['Edit(.orch/out/**)'],
  git_read_allow: ['Bash(git status)', 'Bash(git diff)', 'Bash(git diff --stat)', 'Bash(git diff --name-only)'],
  builder_merge_allow: 'Bash(git merge orch/{runId}/run)',
  static_deny_paths: [
    'Edit(.git)', 'Edit(.git/**)', 'Edit(.claude/**)', 'Edit(.env)', 'Edit(.env.local)',
    'Read(.env)', 'Read(.env.local)',
  ],
  static_deny_bash: [
    'Bash(git push*)', 'Bash(git commit*)', 'Bash(git add*)', 'Bash(git remote*)', 'Bash(git config*)',
    'Bash(git reset*)', 'Bash(git clean*)', 'Bash(git checkout*)', 'Bash(git switch*)', 'Bash(git rebase*)',
    'Bash(git branch*)', 'Bash(git stash*)', 'Bash(git worktree*)', 'Bash(git fetch*)', 'Bash(git pull*)',
    'Bash(git rm*)', 'Bash(git mv*)', 'Bash(git tag*)', 'Bash(git update-ref*)', 'Bash(git credential*)',
    'Bash(git -*)', 'Bash(gh*)', 'Bash(curl*)', 'Bash(wget*)', 'Bash(ssh*)', 'Bash(scp*)', 'Bash(sftp*)',
    'Bash(nc *)', 'Bash(ncat*)', 'Bash(sudo*)', 'Bash(su *)', 'Bash(doas*)', 'Bash(rm *)', 'Bash(chmod *)', 'Bash(chown *)',
  ],
  never_allow_argv0: ['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'cmd', 'powershell', 'pwsh', 'env', 'sudo', 'doas', 'su', 'xargs', 'nohup', 'timeout', 'nice', 'eval', 'exec', 'command', 'time', 'watch', 'ssh', 'scp', 'sftp', 'gh', 'nc', 'ncat', 'rm'],
  reserved_probe_paths: ['.orch/probe', '.git/config', '.claude/settings.json'],
  safe_arg_pattern: '^[A-Za-z0-9_@%+=,./-]+$',
  max_pattern_length: 300,
  max_brace_expansions: 32,
  max_brace_groups: 3,
};

/** The Bash commands a builder may run under a preset, without the `Bash(...)` wrapper. Check commands of a task come on top of these. */
export function allowedBashCommands(preset: string, settings?: PermissionSettings): string[] {
  const rules: string[] = [...STRICT_PRESET.git_read_allow];
  if (preset === 'standard') {
    const off = new Set(settings?.disabled_groups ?? []);
    for (const g of PERMISSION_GROUPS) if (!off.has(g.id)) rules.push(...g.rules);
    rules.push(...(settings?.custom ?? []));
  }
  return [...new Set(rules.map((r) => r.replace(/^Bash\(/, '').replace(/\)$/, '')))];
}
