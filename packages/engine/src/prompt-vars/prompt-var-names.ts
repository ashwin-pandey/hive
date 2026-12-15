// Variable names the engine passes to PromptOps.renderPrompt, per prompt kind.
// Source: the placeholder table of docs/foundation/prompt-spec.md (used_by column) and the packaged templates.
// Each list is sorted ascending (plain string order) and has no duplicates.
import type { PromptKind } from '@orch/core/ports';

export const PROMPT_VAR_NAMES: Record<PromptKind, string[]> = {
  planner: [
    'base_branch', 'builder_commands', 'builder_models', 'fast_test', 'goal', 'readme_excerpt', 'repo', 'repo_files', 'run_id',
    'universal_instructions', 'user_guidance',
  ],
  plan_review: ['fast_test', 'goal', 'plan_json', 'repo_files', 'universal_instructions'],
  plan_revise: ['fast_test', 'gaps', 'goal', 'plan_json', 'repo_files', 'universal_instructions', 'user_guidance'],
  builder: [
    'allow_empty', 'attempt', 'checks', 'creates', 'dependency_summaries', 'goal', 'max_attempts', 'memory_notes',
    'merge_instruction', 'phase', 'previous_failure', 'protected_globs', 'run_id', 'scope_allow', 'scope_deny',
    'task_description', 'task_id', 'task_n', 'task_title', 'universal_instructions', 'user_guidance',
  ],
  qa: [
    'allow_empty', 'attempt', 'builder_summary', 'changed_files', 'check_results', 'checks', 'creates', 'memory_notes',
    'qa_test_globs', 'run_id', 'scope_allow', 'task_description', 'task_id', 'task_n', 'task_title', 'universal_instructions',
  ],
};
