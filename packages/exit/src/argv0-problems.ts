import type { ExitContract } from '@orch/core/types';

const SAFE_ARGV0 = /^[A-Za-z0-9_.@+/-]+$/;

const SHELL_OR_WRAPPERS = new Set<string>([
  'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'csh', 'tcsh', 'cmd', 'powershell', 'pwsh',
  'env', 'sudo', 'doas', 'su', 'xargs', 'nohup', 'timeout', 'nice', 'eval', 'exec',
  'command', 'time', 'watch',
]);

/** Reports checks whose argv[0] is a shell string (S1) or a shell or wrapper command (S2). Pure. */
export function argv0Problems(contract: ExitContract): string[] {
  const problems: string[] = [];
  for (const check of contract.checks) {
    const a0 = check.argv[0] ?? '';
    if (!SAFE_ARGV0.test(a0)) {
      problems.push(`S1 check ${check.id}: argv[0] "${a0}" must match ^[A-Za-z0-9_.@+/-]+$`);
    }
    const base = a0.split('/').pop() ?? '';
    if (SHELL_OR_WRAPPERS.has(base)) {
      problems.push(`S2 check ${check.id}: argv[0] "${a0}" is a shell or wrapper`);
    }
  }
  return problems;
}
