import type { AgentRun, ClaudeAdapterConfig, ProbeRequest, ProbeResult, RunRequest, SessionEvent } from '@orch/core/ports';
import { PROBE_TIMEOUT_MS } from '../constants';
import { classifyProbeFinish } from './classify-probe-finish';
import { runVersionCommand, type VersionResult } from './run-version-command';

export type RunSession = (req: RunRequest, onEvent: (e: SessionEvent) => void) => AgentRun;

/** Account health check: `claude --version`, then one single-turn session, classified into a ProbeResult. Never throws. */
export async function probeClaude(
  cfg: ClaudeAdapterConfig,
  runSession: RunSession,
  req: ProbeRequest,
  versionCheck: (cfg: ClaudeAdapterConfig, accountConfigDir: string, timeoutMs?: number, command?: { bin?: string | null; args?: string[]; env?: Record<string, string> }) => Promise<VersionResult> = runVersionCommand,
): Promise<ProbeResult> {
  try {
    const version = await versionCheck(cfg, req.accountConfigDir, undefined, { bin: req.command ?? null, args: req.commandArgs ?? [], env: req.commandEnv ?? {} });
    if (!version.ok) return version;

    const request: RunRequest = {
      sessionId: 's_00000000',
      runId: 'r-000000',
      taskId: null,
      role: 'planner',
      model: req.model ?? 'haiku',
      workdir: cfg.scratchDir,
      prompt: 'Reply with the single word OK.',
      system: '',
      limits: { maxTurns: 1, timeoutMs: PROBE_TIMEOUT_MS },
      policy: { allowedTools: [], disallowedTools: [], settingsPath: '' },
      gitIdentity: null,
      accountConfigDir: req.accountConfigDir,
      env: {},
      rawLogPath: '',
      ...(req.command !== undefined && req.command !== null ? { claudeCommand: req.command } : {}),
      ...(req.commandArgs !== undefined ? { commandArgs: req.commandArgs } : {}),
      ...(req.commandEnv !== undefined ? { commandEnv: req.commandEnv } : {}),
    };

    let spawnError: { code: string | null; message: string } | null = null;
    const run = runSession(request, (e: SessionEvent) => {
      if (e.type === 'spawn_error') spawnError = { code: e.code, message: e.message };
    });
    const finish = await run.finished;

    return classifyProbeFinish({ finish, version: version.version, spawnError });
  } catch (err) {
    return { ok: false, code: 'error', message: String((err as Error)?.message ?? err).slice(0, 200) };
  }
}
