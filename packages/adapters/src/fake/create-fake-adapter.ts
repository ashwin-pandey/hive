import type { AdapterDeps, AgentAdapter, AgentRun, ProbeResult, RunRequest, SessionEvent } from '@orch/core/ports';
import { FAKE_PID_BASE } from '../constants';
import { FakeRun } from './fake-run';
import { parseScenario } from './parse-scenario';
import type { FakeStep } from './parse-scenario';

const SCENARIO_NAME = /^[a-z0-9_]+$/;

function coded(message: string, code: string): Error {
  return Object.assign(new Error(message), { code });
}

/** Reads and parses one scenario file. Rejects with code `no_scenario` or `bad_scenario`. */
async function loadScenario(scenariosDir: string, name: string, deps: AdapterDeps): Promise<FakeStep[]> {
  if (!SCENARIO_NAME.test(name)) throw coded('unknown scenario: ' + name, 'no_scenario');
  let text: string;
  try {
    text = await deps.fs.readFile(scenariosDir + '/' + name + '.jsonl');
  } catch {
    throw coded('unknown scenario: ' + name, 'no_scenario');
  }
  try {
    return parseScenario(text);
  } catch (error) {
    throw coded(error instanceof Error ? error.message : String(error), 'bad_scenario');
  }
}

/** Scripted AgentAdapter (provider `fake`): plays scenario files instead of starting a process. */
export function createFakeAdapter(cfg: { scenariosDir: string }, deps: AdapterDeps): AgentAdapter {
  let counter = 0;
  return {
    provider: 'fake',
    async probe(): Promise<ProbeResult> {
      return { ok: true, version: 'fake-1', model: 'fake-model', rate: null };
    },
    run(req: RunRequest, onEvent: (e: SessionEvent) => void): AgentRun {
      counter += 1;
      const pid = FAKE_PID_BASE + counter;
      const name = req.env.ORCH_FAKE_SCENARIO ?? 'success';
      return new FakeRun({
        pid,
        req,
        deps,
        onEvent,
        loadSteps: () => loadScenario(cfg.scenariosDir, name, deps),
      });
    },
    async cancel(run: AgentRun, reason): Promise<void> {
      if (run instanceof FakeRun) return run.cancel(reason);
      await run.finished;
    },
  };
}
