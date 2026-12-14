import { installProviderPolicy, removeProviderPolicy } from './install-provider-policy';
import type { AgentRun, RunFinish } from '@orch/core/ports';
import { dirname } from 'node:path';
import type { Fs, Policy } from '@orch/core/ports';
import type { EngineCtx, LiveSession, SessionHandle } from './engine-state';
import type { SessionFiles } from './read-session-files';
import { ensureTaskWorktree } from './effects/ensure-task-worktree';
import { prepareSessionDir } from './prepare-session-dir';
import { buildSessionVars } from './prompt-vars/build-session-vars';
import { buildRunRequest } from './build-run-request';
import { applyRateLimit } from './apply-rate-limit';
import { resolveCommandCached } from './resolve-command-cached';
import { createEventSink, type EventSink, type SinkHolder } from './session-event-sink';
import { readSessionFiles } from './read-session-files';
import { computeLimitMessage } from './limit-message';
import { endSession } from './end-session';
import { makeSpawnFailureFinish } from './spawn-failure-finish';
import { applyLater } from './apply-later';

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// Local equivalent of policy's writePolicyFile (mkdir, tmp write, rename): that module is not present in this tree.
async function writePolicyFile(fs: Fs, policy: Policy): Promise<void> {
  await fs.mkdir(dirname(policy.settingsPath), { recursive: true });
  const tmp = policy.settingsPath + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(policy.settingsJson, null, 2) + '\n');
  await fs.rename(tmp, policy.settingsPath);
}

const MISSING_FILES: SessionFiles = {
  file: { state: 'missing', result_status: null, verdict: null },
  result: null,
  verdict: null,
  planner_json: null,
  errors: [],
};

/** Runs one session from its `starting` row to a processed end. Never rejects. */
export async function launchSession(ctx: EngineCtx, h: SessionHandle): Promise<void> {
  const { deps, state } = ctx;
  const { log, clock, fs, git, prompts, policy: policyOps, paths } = deps;
  const { session, task, run, account } = h;
  const id = session.id;
  const role = session.role;
  const taskRole = role === 'builder' || role === 'qa';

  let workdir = '';
  let sink: EventSink | null = null;
  let agentRun: AgentRun | null = null;
  let finish: RunFinish;

  try {
    if (taskRole && task) workdir = (await ensureTaskWorktree(ctx, task.id)).path;
    else workdir = (await git.addPlanWorktree(run.id, 'refs/remotes/origin/' + run.base_branch)).path;
    await prepareSessionDir(ctx, h, workdir);

    const vars = await buildSessionVars(ctx, h);
    const prompt = prompts.renderPrompt(h.kind ?? 'planner', vars);

    const policy =
      taskRole && task
        ? policyOps.generatePolicy(JSON.parse(task.contract_json), run.preset, run.id, task.id, role)
        : policyOps.generatePolicy(null, run.preset, run.id, null, 'planner');
    await writePolicyFile(fs, policy);

    let req = await buildRunRequest(ctx, h, { workdir, prompt, policy });
    if (account.command !== null && account.provider !== 'fake') {
      // A custom command may be a shell alias: start the program it stands for, directly, with its variables.
      const resolved = await resolveCommandCached(ctx, account.command);
      if (!resolved.ok) throw new Error(resolved.error);
      req = { ...req, claudeCommand: resolved.value.bin, commandArgs: resolved.value.args, commandEnv: resolved.value.env };
    }
    await installProviderPolicy(fs, account.provider, req);

    const holder: SinkHolder = { buffer: [], flushTimer: null };
    sink = createEventSink(
      ctx,
      holder,
      session.log_path ?? paths.sessionLog(run.id, id),
      (e) => applyRateLimit(ctx, account.id, e),
    );
    const adapter = deps.adapters[account.provider];
    const live = {
      id,
      run: undefined as unknown as AgentRun,
      adapter,
      taskId: task ? task.id : null,
      runId: run.id,
      role,
      buffer: holder.buffer,
      flushTimer: null,
      startedMono: clock.mono(),
    } as LiveSession;
    state.live.set(id, live);
    agentRun = adapter.run(req, sink.onEvent);
    live.run = agentRun;
    sink.start();
    live.flushTimer = holder.flushTimer;
    if (agentRun.pid !== null) {
      await applyLater(ctx).session(id, 'spawn_ok', { expected_from: 'starting', params: { pid: agentRun.pid } });
    }
  } catch (e) {
    log.error('session.spawn_failed', { session: id, error: errText(e) });
    if (sink) sink.stop();
    state.live.delete(id);
    if (agentRun) {
      // Process already started; fall through to the normal end below.
    } else {
      await endSession(ctx, h, makeSpawnFailureFinish(errText(e)), MISSING_FILES, null);
      return;
    }
  }

  try {
    finish = await agentRun!.finished;
    await removeProviderPolicy(fs, account.provider, { accountConfigDir: account.config_dir, workdir });
    sink!.stop();
    await sink!.flush();
    state.live.delete(id);

    let files: SessionFiles = MISSING_FILES;
    let limit: { resets_at: number | null } | null = null;
    try {
      files = await readSessionFiles(ctx, h, workdir, finish);
      limit = computeLimitMessage(ctx, finish);
    } catch (e) {
      files = MISSING_FILES;
      limit = null;
      log.error('job.error', { job: `launch:${id}`, error: errText(e) });
    }
    await endSession(ctx, h, finish, files, limit);
  } catch (e) {
    log.error('job.error', { job: `launch:${id}`, error: errText(e) });
  } finally {
    state.live.delete(id);
  }
}
