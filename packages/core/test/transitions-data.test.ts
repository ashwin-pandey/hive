import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { selectTransition } from '../src/select-transition';
import type { Caps, GuardFacts, Machine } from '../src/ports';

// The seeded canonical machines (packages/core/src/transitions.json).
const data = JSON.parse(readFileSync(new URL('../src/transitions.json', import.meta.url), 'utf8'));
const task: Machine = data.machines.task;
const run: Machine = data.machines.run;
const caps: Caps = data.caps;
const facts = (over: Partial<GuardFacts> = {}): GuardFacts => ({
  attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, fix_rounds: 0,
  deps_satisfied: false, can_dispatch: false, plan_valid: false, planner_sessions: 0, reaped_sessions: 0,
  pause_on_limit: false, has_merged_task: false, pause_reason: null, ...over,
});
const pick = (m: Machine, from: string, ev: string, f: GuardFacts) => {
  const r = selectTransition(m, from, ev, f, caps);
  return r === null ? null : r.to + (r.increments.length ? ' +' + r.increments.join(',') : '');
};

describe('transitions.json caps', () => {
  it('has the v1 caps', () => {
    expect(caps).toEqual({ quality_attempts: 3, infra_attempts: 3, conflict_rounds: 2, format_retries: 1, fix_rounds: 2, planner_attempts: 3, reap_free: 5 });
  });
});

describe('every guard named in the data is known to evalGuard', () => {
  it('selectTransition never throws for any (from, event) of any machine', () => {
    for (const m of Object.values(data.machines) as Machine[]) {
      for (const tr of m.transitions) {
        expect(() => selectTransition(m, tr.from, tr.event, facts(), caps)).not.toThrow();
      }
    }
  });
});

describe('task machine', () => {
  it('blocked + deps_met needs satisfied deps', () => {
    expect(pick(task, 'blocked', 'deps_met', facts({ deps_satisfied: true }))).toBe('ready');
    expect(pick(task, 'blocked', 'deps_met', facts())).toBeNull();
  });

  it('ready + dispatch_build needs can_dispatch', () => {
    expect(pick(task, 'ready', 'dispatch_build', facts({ can_dispatch: true }))).toBe('building');
    expect(pick(task, 'ready', 'dispatch_build', facts())).toBeNull();
  });

  it('build_done always goes to checking', () => {
    expect(pick(task, 'building', 'build_done', facts())).toBe('checking');
  });

  it('build_incomplete: format retry first, then quality attempts, then needs_you', () => {
    expect(pick(task, 'building', 'build_incomplete', facts())).toBe('ready +format_retries');
    expect(pick(task, 'building', 'build_incomplete', facts({ format_retries: 1 }))).toBe('ready +attempt');
    expect(pick(task, 'building', 'build_incomplete', facts({ format_retries: 1, attempt: 2 }))).toBe('needs_you +attempt');
  });

  it('build_failed: infra attempts then needs_you', () => {
    expect(pick(task, 'building', 'build_failed', facts({ infra_attempt: 1 }))).toBe('ready +infra_attempt');
    expect(pick(task, 'building', 'build_failed', facts({ infra_attempt: 2 }))).toBe('needs_you +infra_attempt');
  });

  it('build_reaped: the first 5 reaped sessions are free, then infra attempts', () => {
    expect(pick(task, 'building', 'build_reaped', facts({ reaped_sessions: 5 }))).toBe('ready');
    expect(pick(task, 'building', 'build_reaped', facts({ reaped_sessions: 6 }))).toBe('ready +infra_attempt');
    expect(pick(task, 'building', 'build_reaped', facts({ reaped_sessions: 6, infra_attempt: 2 }))).toBe('needs_you +infra_attempt');
  });

  it('merge_conflict: two rounds, then needs_you', () => {
    expect(pick(task, 'merging', 'merge_conflict', facts({ conflict_rounds: 1 }))).toMatch(/^ready/);
    expect(pick(task, 'merging', 'merge_conflict', facts({ conflict_rounds: 2 }))).toMatch(/^needs_you/);
  });

  it('merge_red returns to ready while attempts remain', () => {
    expect(pick(task, 'merging', 'merge_red', facts({ attempt: 1 }))).toBe('ready +attempt');
    expect(pick(task, 'merging', 'merge_red', facts({ attempt: 2 }))).toBe('needs_you +attempt');
  });

  it('qa_fail returns to ready while attempts remain', () => {
    expect(pick(task, 'qa', 'qa_fail', facts())).toBe('ready +attempt');
    expect(pick(task, 'qa', 'qa_fail', facts({ attempt: 2 }))).toBe('needs_you +attempt');
  });
});

describe('run machine', () => {
  it('planning + plan_failed retries while planner attempts remain', () => {
    expect(pick(run, 'planning', 'plan_failed', facts({ planner_sessions: 2 }))).toBe('planning');
    expect(pick(run, 'planning', 'plan_failed', facts({ planner_sessions: 3 }))).toBe('failed');
  });

  it('all_tasks_terminal: finishing when something merged, else failed', () => {
    expect(pick(run, 'running', 'all_tasks_terminal', facts({ has_merged_task: true }))).toBe('finishing');
    expect(pick(run, 'running', 'all_tasks_terminal', facts())).toBe('failed');
  });

  it('resume: final-check pause goes to finishing, any other pause to running', () => {
    expect(pick(run, 'paused', 'resume', facts({ pause_reason: 'final_check_failed' }))).toBe('finishing');
    expect(pick(run, 'paused', 'resume', facts({ pause_reason: 'budget' }))).toBe('running');
  });

  it('final_check_fail: fix rounds then paused', () => {
    expect(pick(run, 'finishing', 'final_check_fail', facts({ fix_rounds: 1 }))).toBe('running +fix_rounds');
    expect(pick(run, 'finishing', 'final_check_fail', facts({ fix_rounds: 2 }))).toBe('paused');
  });
});
