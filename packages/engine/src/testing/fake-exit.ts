import type { CheckResultInput, ExitOps } from '@orch/core/ports';

/** Recording fake of the exit-check port. Defaults pass; `overrides[method]` replaces a default. */
export interface FakeExit extends ExitOps {
  calls: Array<{ method: string; args: unknown[] }>;
  overrides: Partial<ExitOps>;
}

function makeRow(
  kind: CheckResultInput['kind'],
  checkId: string,
  label: string,
  exitCode: number | null,
  durationMs: number,
): CheckResultInput {
  return { kind, check_id: checkId, label, status: 'pass', exit_code: exitCode, duration_ms: durationMs, output_tail: '' };
}

export function createFakeExit(): FakeExit {
  const calls: FakeExit['calls'] = [];
  const overrides: Partial<ExitOps> = {};
  const record = (method: string, args: unknown[]): void => {
    calls.push({ method, args });
  };

  return {
    calls,
    overrides,
    scopeCheck(contract, changed) {
      record('scopeCheck', [contract, changed]);
      return overrides.scopeCheck ? overrides.scopeCheck(contract, changed) : makeRow('scope', 'scope', 'Scope', null, 0);
    },
    protectedCheck(contract, changed) {
      record('protectedCheck', [contract, changed]);
      return overrides.protectedCheck
        ? overrides.protectedCheck(contract, changed)
        : makeRow('protected', 'protected', 'Protected files', null, 0);
    },
    emptyDiffCheck(contract, changed) {
      record('emptyDiffCheck', [contract, changed]);
      return overrides.emptyDiffCheck
        ? overrides.emptyDiffCheck(contract, changed)
        : makeRow('empty_diff', 'empty_diff', 'Empty diff', null, 0);
    },
    async runContract(taskId, contract) {
      record('runContract', [taskId, contract]);
      if (overrides.runContract) return overrides.runContract(taskId, contract);
      return contract.checks.map((c) => makeRow('contract', c.id, c.label, 0, 10));
    },
    async runFinalCheck(cwd, argv, timeoutS) {
      record('runFinalCheck', [cwd, argv, timeoutS]);
      if (overrides.runFinalCheck) return overrides.runFinalCheck(cwd, argv, timeoutS);
      return makeRow('final', 'final', 'Full test suite', 0, 50);
    },
    classifyQa(verdict, builderProfileId, qaProfileId) {
      record('classifyQa', [verdict, builderProfileId, qaProfileId]);
      if (overrides.classifyQa) return overrides.classifyQa(verdict, builderProfileId, qaProfileId);
      const reasons: string[] = [];
      if (builderProfileId === qaProfileId) reasons.push('qa profile equals builder profile');
      if (verdict.verdict === 'fail') reasons.push('verdict fail');
      if (verdict.findings.some((f) => f.severity === 'high')) reasons.push('high finding');
      return { outcome: reasons.length > 0 ? 'fail' : 'pass', reasons };
    },
    qaScopeCheck(entries) {
      record('qaScopeCheck', [entries]);
      return overrides.qaScopeCheck ? overrides.qaScopeCheck(entries) : makeRow('scope', 'qa_scope', 'QA scope', null, 0);
    },
  };
}
