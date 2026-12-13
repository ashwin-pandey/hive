import { describe, it, expect, afterEach } from 'vitest';
import { createWorld, type World } from '../helpers/world';

let w: World | null = null;
afterEach(async () => { await w?.cleanup(); w = null; });
const T = 120000;

describe('engine-spec 19 scenario 4: QA fails, then passes', () => {
  it('a failing verdict sends the task back with its findings; the next QA passes and the run finishes', async () => {
    w = await createWorld({ tasks: 1 });
    w.useScenario('both', 'qa_fail');
    await w.start();
    await w.until(() => w!.task(1).attempt >= 1);
    expect(w.task(1).last_failure).toContain('QA review failed. Fix these findings:');
    const findings = w.db.read.listFindings(w.taskId(1));
    expect(findings.length).toBeGreaterThanOrEqual(1);
    expect(findings[0]).toMatchObject({ severity: 'medium' });
    w.useScenario('both', 'pass');
    await w.until(() => w!.runState() === 'done');
    expect(w.taskState(1)).toBe('merged');
    expect(w.events('qa.verdict').map((e) => e.payload.verdict)).toEqual(['fail', 'pass']);
  }, T);
});

describe('engine-spec 19 scenario 10: budget exhausted, then resume', () => {
  it('with session_budget 2 the run pauses with budget.exhausted; resumeRun adds 10 and the run finishes', async () => {
    w = await createWorld({ tasks: 1, budget: 2 });
    w.useScenario('both', 'qa_fail');
    await w.start();
    await w.until(() => w!.runState() === 'paused');
    expect(w.db.read.getRun(w.runId)).toMatchObject({ state: 'paused', pause_reason: 'budget' });
    expect(w.events('budget.exhausted').map((e) => e.payload)).toEqual([{ session_budget: 2, used: 2 }]);
    w.useScenario('both', 'pass');
    expect(await w.engine.resumeRun(w.runId)).toEqual({ ok: true });
    expect(w.db.read.getRun(w.runId)!.session_budget).toBe(12);
    await w.until(() => w!.runState() === 'done');
    expect(w.taskState(1)).toBe('merged');
  }, T);
});
