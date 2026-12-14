import type { RunRequest } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';

/** The text sent as the prompt: `codex exec` has no separate system-prompt flag, so the system text comes first. */
export function composePrompt(req: Pick<RunRequest, 'system' | 'prompt'>): string {
  const body = req.system === '' ? req.prompt : `${req.system}\n\n---\n\n${req.prompt}`;
  return body.startsWith('-') ? '\n' + body : body;
}

/**
 * Arguments (after the executable) for one headless `codex exec` session.
 * Safety comes from the sandbox: writes only inside the workspace, no network, never asking for approval.
 * Commands on the deny list are blocked on top of that by the rules file (see rules.ts).
 */
export function buildArgv(req: RunRequest): Argv {
  return [
    'exec',
    '--json',
    '--model', req.model,
    '--sandbox', 'workspace-write',
    '--cd', req.workdir,
    '--skip-git-repo-check',
    '--color', 'never',
    '-c', 'approval_policy="never"',
    '-c', 'sandbox_workspace_write.network_access=false',
    '-c', 'web_search="disabled"',
    composePrompt(req),
  ];
}
