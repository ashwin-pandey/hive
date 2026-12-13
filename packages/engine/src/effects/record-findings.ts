import type { EffectCtx } from '../effect-types';

/**
 * TX effect `record_findings`: inserts one finding row and one `finding.recorded` event per finding,
 * then one `qa.verdict` event (written for both pass and fail).
 */
export function recordFindings(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) throw new Error('recordFindings needs a task');
  const findings = ec.params.findings ?? [];
  const sessionId = ec.params.session_id ?? null;

  for (const f of findings) {
    if (sessionId === null) throw new Error('recordFindings needs session_id');
    const id = ec.t.insertFinding({
      run_id: task.run_id,
      task_id: task.id,
      session_id: sessionId,
      severity: f.severity,
      file: f.file,
      line: f.line,
      reason: f.reason,
      created_at: ec.now,
    });
    ec.t.insertEvent({
      run_id: task.run_id,
      task_id: task.id,
      session_id: sessionId,
      ts: ec.now,
      kind: 'finding.recorded',
      payload: { finding_id: id, severity: f.severity, file: f.file, line: f.line, reason: f.reason },
    });
  }

  ec.t.insertEvent({
    run_id: task.run_id,
    task_id: task.id,
    session_id: sessionId,
    ts: ec.now,
    kind: 'qa.verdict',
    payload: {
      verdict: ec.event === 'qa_pass' ? 'pass' : 'fail',
      summary: ec.params.verdict_summary ?? '',
      finding_count: findings.length,
      attempt: task.attempt,
    },
  });
}
