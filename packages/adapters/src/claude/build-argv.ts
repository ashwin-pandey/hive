import type { RunRequest } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';

/**
 * The argument list (after the executable) for one headless Claude Code session.
 * Order is fixed: the prompt comes right after `-p` because `--allowedTools` and
 * `--disallowedTools` are variadic and would swallow a later positional argument.
 */
export function buildArgv(req: RunRequest): Argv {
  // A prompt starting with '-' would be read by the CLI as a flag; a leading newline prevents that.
  const prompt = req.prompt.startsWith('-') ? '\n' + req.prompt : req.prompt;
  const argv: Argv = [
    '-p', prompt,
    '--model', req.model,
    '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'dontAsk', '--permission-prompts', 'none',
  ];
  if (req.system !== '') argv.push('--append-system-prompt', req.system);
  argv.push('--setting-sources', 'user');
  if (req.policy.settingsPath !== '') argv.push('--settings', req.policy.settingsPath);
  argv.push('--disable-slash-commands', '--strict-mcp-config', '--max-turns', String(req.limits.maxTurns));
  if (req.policy.allowedTools.length > 0) argv.push('--allowedTools', ...req.policy.allowedTools);
  if (req.policy.disallowedTools.length > 0) argv.push('--disallowedTools', ...req.policy.disallowedTools);
  return argv;
}
