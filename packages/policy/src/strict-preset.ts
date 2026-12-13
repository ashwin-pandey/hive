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
