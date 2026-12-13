import type { EngineCtx, SessionHandle } from './engine-state';

/**
 * Prepares `<workdir>/.orch/out` and `<workdir>/.orch/in` before a session starts (engine-spec.md section 8.2 steps 2-3).
 * Stale out files are removed first, so a result from an earlier session can never be read.
 * Builder and QA handles (task not null) also get the context pack; planner-role handles get directories only.
 */
export async function prepareSessionDir(ctx: EngineCtx, h: SessionHandle, workdir: string): Promise<void> {
  const { fs, memory } = ctx.deps;
  const outDir = `${workdir}/.orch/out`;
  const inDir = `${workdir}/.orch/in`;

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });
  await fs.mkdir(inDir, { recursive: true });

  const task = h.task;
  if (task === null) return;

  const run = h.run;
  // Same names as core's runBranch(runId) and taskBranch(taskId): `orch/<runId>/run` and `orch/<runId>/t<n>`.
  const taskPack = {
    id: task.id,
    n: task.n,
    title: task.title,
    phase: task.phase,
    description: task.description,
    contract: JSON.parse(task.contract_json),
    attempt: task.attempt,
    run_branch: `orch/${run.id}/run`,
    task_branch: `orch/${run.id}/t${task.n}`,
    base_sha: task.base_sha,
  };
  await fs.writeFile(`${inDir}/task.json`, JSON.stringify(taskPack));
  await fs.writeFile(`${inDir}/memory.md`, await memory.readSlice(run.id));
  if (task.last_failure !== null) {
    await fs.writeFile(`${inDir}/previous-failure.md`, task.last_failure);
  }
}
