import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Preset, Role } from '@orch/core/enums';
import type { Policy } from '@orch/core/ports';
import type { ExitContract, RunId, TaskId } from '@orch/core/types';
import { createPolicyOps } from '../src/generate-policy';
import { PolicyError } from '../src/policy-error';

interface GoldenInput { preset: string; role: string; runId: string; taskId: string | null; home: string; contract: ExitContract | null }
interface Golden { name: string; adversarial: boolean; input: GoldenInput; expected: Policy | { error: string } }

const dir = new URL('../golden/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const goldens: Golden[] = files.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Golden);

function run(g: Golden): Policy {
  const i = g.input;
  const planner = i.role === 'planner';
  const ops = createPolicyOps({ home: i.home });
  return ops.generatePolicy(
    planner ? null : i.contract,
    i.preset as Preset,
    i.runId as RunId,
    planner ? null : (i.taskId as TaskId),
    i.role as Role,
  );
}

describe('generatePolicy against policy-golden', () => {
  it('finds all 21 golden files, at least 8 adversarial', () => {
    expect(goldens).toHaveLength(21);
    expect(goldens.filter((g) => g.adversarial).length).toBeGreaterThanOrEqual(8);
  });

  for (const g of goldens) {
    it(`${g.name}`, () => {
      if ('error' in g.expected) {
        let caught: unknown = null;
        try {
          run(g);
        } catch (e) {
          caught = e;
        }
        expect(caught).toBeInstanceOf(PolicyError);
        expect((caught as PolicyError).code).toBe(g.expected.error);
      } else {
        expect(run(g)).toEqual(g.expected);
      }
    });
  }
});
