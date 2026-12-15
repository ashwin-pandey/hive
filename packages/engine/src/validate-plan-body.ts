import type { GraphNode, OverlapConflict, PlanBody, PlanTask } from '@orch/core/types';
import { detectCycles } from '@orch/core/scheduler/detect-cycles';
import { unknownDeps } from '@orch/core/scheduler/unknown-deps';
import { overlapCheck } from '@orch/core/scheduler/overlap-check';
import { normalizeContract } from '@orch/exit/normalize-contract';
import { ContractError } from '@orch/exit/contract-error';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const isIntArray = (v: unknown): v is number[] => Array.isArray(v) && v.every(isInt);

/** Messages from normalizeContract for an untrusted contract; empty when it is valid. */
function contractErrors(raw: unknown): string[] {
  try {
    normalizeContract(raw);
    return [];
  } catch (err) {
    if (err instanceof ContractError) return err.errors;
    throw err;
  }
}

function checkTask(task: unknown, i: number, errors: string[]): void {
  const at = `$.tasks[${i}]`;
  if (!isRecord(task)) {
    errors.push(`${at}: must be an object`);
    return;
  }
  const n = task.n;
  if (!isInt(n) || n < 1) errors.push(`${at}.n: must be a positive integer`);
  if (!isNonEmptyString(task.title)) errors.push(`${at}.title: must be a non-empty string`);
  if (typeof task.phase !== 'string') errors.push(`${at}.phase: must be a string`);
  if (!isNonEmptyString(task.description)) errors.push(`${at}.description: must be a non-empty string`);
  if (!isIntArray(task.deps)) errors.push(`${at}.deps: must be an array of integers`);
  if (!isStringArray(task.owns_shared)) errors.push(`${at}.owns_shared: must be an array of strings`);
  if (task.contract === undefined) {
    errors.push(`${at}.contract: required`);
  } else {
    for (const message of contractErrors(task.contract)) errors.push(`${at}.contract: ${message}`);
  }
}

function conflictMessage(c: OverlapConflict): string {
  if (c.kind === 'overlap') return `tasks ${c.tasks[0]} and ${c.tasks[1]} overlap: ${c.globs[0]} and ${c.globs[1]}`;
  if (c.kind === 'shared_unowned') return `task ${c.tasks[0]} edits shared file ${c.globs[1]} without owning it`;
  return `tasks ${c.tasks.join(' and ')} both own shared file ${c.globs[0]}`;
}

/** Semantic checks over a plan whose shape is already valid. */
function semanticErrors(tasks: PlanTask[]): string[] {
  const numbers = tasks.map((t) => t.n).sort((a, b) => a - b);
  if (numbers.some((n, k) => n !== k + 1)) return ['task numbers must be unique and contiguous from 1'];

  const nodes: GraphNode[] = tasks.map((t) => ({ n: t.n, deps: t.deps }));
  const errors: string[] = [];
  for (const cycle of detectCycles(nodes)) errors.push(`dependency cycle: ${cycle.join(' -> ')}`);
  for (const u of unknownDeps(nodes)) errors.push(`task ${u.n} depends on unknown task ${u.dep}`);
  const conflicts = overlapCheck({
    tasks: tasks.map((t) => ({ n: t.n, deps: t.deps, allow: t.contract.scope.allow, owns_shared: t.owns_shared })),
  });
  for (const c of conflicts) errors.push(conflictMessage(c));
  return errors;
}

/** Validates an untrusted planner result: shape per task, then semantic plan rules. */
export function validatePlanBody(raw: unknown): { ok: true; body: PlanBody } | { ok: false; errors: string[] } {
  if (!isRecord(raw)) return { ok: false, errors: ['$: must be an object'] };
  const list: unknown = raw.tasks;
  if (!Array.isArray(list) || list.length === 0) return { ok: false, errors: ['$.tasks: must be a non-empty array'] };
  const tasks: unknown[] = list;

  const errors: string[] = [];
  if (raw.title !== undefined && (!isNonEmptyString(raw.title) || raw.title.length > 80)) errors.push('$.title: must be a non-empty string of at most 80 characters');
  tasks.forEach((task, i) => checkTask(task, i, errors));
  if (errors.length > 0) return { ok: false, errors };

  const semantic = semanticErrors(tasks as PlanTask[]);
  if (semantic.length > 0) return { ok: false, errors: semantic };

  const body: unknown = raw;
  return { ok: true, body: body as PlanBody };
}
