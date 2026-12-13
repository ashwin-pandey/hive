import type { PromptOps, PromptKind } from '@orch/core/ports';

/** Recording fake of PromptOps. Renders a predictable text: `SYSTEM <kind>` and `USER <kind> <json vars>`. */
export interface FakePrompts extends PromptOps {
  calls: Array<{ kind: PromptKind; vars: Record<string, string> }>;
}

export function createFakePrompts(): FakePrompts {
  const calls: FakePrompts['calls'] = [];
  return {
    calls,
    renderPrompt(kind: PromptKind, vars: Record<string, string>): { system: string; user: string } {
      calls.push({ kind, vars });
      return { system: 'SYSTEM ' + kind, user: 'USER ' + kind + ' ' + JSON.stringify(vars) };
    },
  };
}
