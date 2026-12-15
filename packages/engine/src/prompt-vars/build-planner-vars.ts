// Variables of the three planner-role prompts (planner, plan_review, plan_revise). Pure: no I/O.
// The exact key sets are fixed by prompt-spec.md section 3; the golden files in prompts/examples pin the values.
import type { Argv, Run } from '@orch/core/types';
import { formatList, orNone } from './format-list';

export interface PlannerVarsInput {
  universal: string;
  run: Run;
  fast_test: Argv;
  repo_files: string[];
  readme: string | null;
  plan_json: string | null;
  gaps: string[];
  user_guidance: string | null;
  /** Planner only: the builder models this Hive has, and the commands they may run. */
  builder_models?: string;
  builder_commands?: string;
}

export function buildPlannerVars(kind: 'planner' | 'plan_review' | 'plan_revise', input: PlannerVarsInput): Record<string, string> {
  const common = {
    universal_instructions: input.universal,
    goal: input.run.goal,
    fast_test: JSON.stringify(input.fast_test),
    repo_files: input.repo_files.length === 0 ? '(none)' : input.repo_files.join('\n'),
  };

  if (kind === 'planner') {
    return {
      universal_instructions: common.universal_instructions,
      run_id: input.run.id,
      repo: input.run.repo,
      base_branch: input.run.base_branch,
      builder_models: input.builder_models ?? '(none configured)',
      builder_commands: input.builder_commands ?? '(none)',
      goal: common.goal,
      fast_test: common.fast_test,
      repo_files: common.repo_files,
      readme_excerpt: orNone(input.readme),
      user_guidance: orNone(input.user_guidance),
    };
  }

  if (input.plan_json === null) throw new Error('plan_json missing');

  if (kind === 'plan_review') {
    return {
      universal_instructions: common.universal_instructions,
      goal: common.goal,
      fast_test: common.fast_test,
      repo_files: common.repo_files,
      plan_json: input.plan_json,
    };
  }

  return {
    universal_instructions: common.universal_instructions,
    goal: common.goal,
    fast_test: common.fast_test,
    repo_files: common.repo_files,
    user_guidance: orNone(input.user_guidance),
    plan_json: input.plan_json,
    gaps: formatList(input.gaps),
  };
}
