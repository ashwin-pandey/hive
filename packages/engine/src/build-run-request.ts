// Subpath imports: bare '@orch/core' has no exports entry (see engine-state.ts).
import type { Policy, RunRequest } from '@orch/core/ports';
import type { EngineCtx, SessionHandle } from './engine-state';

export interface RequestInput {
  workdir: string;
  prompt: { system: string; user: string };
  policy: Policy;
}

const DEFAULT_SCENARIO = 'success';

/** First line of the scenario file, trimmed; 'success' when the file is missing or the line is empty. */
async function fakeScenario(ctx: EngineCtx, scenarioPath: string): Promise<string> {
  let text: string;
  try {
    text = await ctx.deps.fs.readFile(scenarioPath);
  } catch {
    return DEFAULT_SCENARIO;
  }
  const first = (text.split('\n')[0] ?? '').trim();
  return first === '' ? DEFAULT_SCENARIO : first;
}

/** Assembles the adapter RunRequest for a session from its handle, the rendered prompt and the policy. */
export async function buildRunRequest(ctx: EngineCtx, h: SessionHandle, a: RequestInput): Promise<RunRequest> {
  const { deps } = ctx;
  const { session, run, profile, account } = h;
  const role = session.role;
  const roleCfg = deps.config.roles[role];

  let gitIdentity: RunRequest['gitIdentity'] = null;
  if (role === 'builder') {
    const settings = deps.db.read.getSettings();
    gitIdentity = { name: settings.git_user_name, email: settings.git_user_email };
  }

  let env: Record<string, string> = {};
  if (account.provider === 'fake') {
    env = { ORCH_FAKE_SCENARIO: await fakeScenario(ctx, account.config_dir + '/scenario.txt') };
  }

  return {
    sessionId: session.id,
    runId: run.id,
    taskId: session.task_id,
    role,
    model: profile.model,
    workdir: a.workdir,
    prompt: a.prompt.user,
    system: a.prompt.system,
    limits: { maxTurns: roleCfg.max_turns, timeoutMs: roleCfg.timeout_s * 1000 },
    policy: {
      allowedTools: a.policy.allowedTools,
      disallowedTools: a.policy.disallowedTools,
      settingsPath: a.policy.settingsPath,
    },
    claudeCommand: account.command,
    accountConfigDir: account.config_dir,
    gitIdentity,
    env,
    rawLogPath: deps.paths.sessionRaw(run.id, session.id),
  };
}
