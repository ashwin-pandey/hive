import type { RunRequest } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';

/** The text sent as the prompt: the CLI has no separate system-prompt flag, so the system text comes first. */
export function composePrompt(req: Pick<RunRequest, 'system' | 'prompt'>): string {
  const body = req.system === '' ? req.prompt : `${req.system}\n\n---\n\n${req.prompt}`;
  // A prompt starting with '-' would be read as a flag.
  return body.startsWith('-') ? '\n' + body : body;
}

/**
 * Arguments (after the executable) for one headless Antigravity session.
 * `--mode auto` lets tool calls run without a prompt; what may actually run is decided by the
 * PreToolUse policy hook (see policy-hook.ts), which denies everything not allowed.
 */
export function buildArgv(req: RunRequest): Argv {
  const seconds = Math.max(1, Math.ceil(req.limits.timeoutMs / 1000));
  return [
    '-p', composePrompt(req),
    '--model', req.model,
    '--output-format', 'stream-json',
    '--mode', 'auto',
    '--disable-slash-commands',
    '--print-timeout', `${seconds}s`,
  ];
}
