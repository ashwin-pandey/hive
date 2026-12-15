/** The permission presets. Strict and Standard are enforced by the policy package; Open sandbox needs containers and is not built yet. */
export type PresetKey = 'strict' | 'standard' | 'open';

export interface PresetInfo {
  label: string;
  available: boolean;
  mode: string;
  allowed: string[];
  denied: string[];
}

const STRICT_ALLOWED = [
  'Read: any file in the task worktree',
  'Edit and Write: only files inside the task scope',
  'Edit and Write: .orch/out/** for the result file',
  'Bash: git status, git diff, git diff --stat, git diff --name-only',
  'Bash: the check commands listed in the task contract',
  'Bash: git merge of the run branch, inside the task worktree only',
];

export const PRESET_ORDER: PresetKey[] = ['strict', 'standard', 'open'];

export const PRESETS: Record<PresetKey, PresetInfo> = {
  strict: {
    label: 'Strict',
    available: true,
    mode: 'Mode: deny anything not listed. Best for unattended runs with small models.',
    allowed: STRICT_ALLOWED,
    denied: [
      'Network: curl, wget, ssh, scp, nc, gh',
      'git push, commit, add, remote, config, reset, checkout, rebase',
      'Read and Edit: .env files, .git, .claude',
      'Edit outside the task scope',
      'Shells, sudo, rm, chmod, chown',
      'Installing packages',
    ],
  },
  standard: {
    label: 'Standard',
    available: true,
    mode: "Mode: everything in Strict, plus the project's own test, lint and build scripts and lockfile installs.",
    allowed: [
      'Everything in Strict',
      'Bash: npm, pnpm or yarn test, and run test, build, lint, typecheck or check scripts',
      'Bash: install from the lockfile only (npm ci, pnpm or yarn install --frozen-lockfile, pip install -r requirements.txt)',
      'Bash: pytest, go test and build, cargo test and build, node --test, bun and deno test, make test, build, lint and check',
      'Bash: node, python and make with any arguments, and npm, pnpm or yarn run (broad: can run any code; switch off in Settings)',
      'Bash: ls and pwd to look around',
      'Bash: git status, diff, log, show and ls-files, and grep, head, tail, wc, cat and echo (read-only; writing with > is blocked)',
    ],
    denied: [
      'Installing or adding packages outside the lockfile',
      'git push, commit, add, remote, config, reset, checkout, rebase',
      'Read and Edit: .env files, .git, .claude',
      'Edit outside the task scope',
      'Shells, sudo, rm, chmod, chown',
      'Network commands by name (curl, wget, ssh, gh). Hive does not block the network itself in version 1: an install can reach the package registry.',
    ],
  },
  open: {
    label: 'Open sandbox',
    available: false,
    mode: 'Mode: no prompts at all. Only safe inside a throwaway container with no network and no secrets. Coming soon, once containers are built.',
    allowed: ['All tools, no prompts', 'Runs in a disposable container', 'Worktree mounted read-write, nothing else'],
    denied: ['Network (blocked by the container)', 'Host files outside the worktree', 'All credentials and tokens'],
  },
};
