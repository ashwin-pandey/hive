import { dirname, join } from 'node:path';
import type { AdapterDeps, CancelReason, SessionEvent } from '@orch/core/ports';
import type { FakeStep } from './parse-scenario';
import { substituteVars } from './substitute-vars';
import type { SubstituteContext } from './substitute-vars';

export interface InterpretControl {
  steps: FakeStep[];
  ctx: SubstituteContext;
  workdir: string;
  deps: Pick<AdapterDeps, 'clock' | 'fs' | 'sleep'>;
  getDeadlineMono(): number;
  cancelReason(): CancelReason | null;
  requestCancel(reason: CancelReason): void;
  whenCancelled(): Promise<void>;
  emit(e: SessionEvent): void;
}

export interface InterpretResult { exit_code: number | null; signal: string | null }

const KILLED: InterpretResult = { exit_code: null, signal: 'SIGTERM' };

function killed(): InterpretResult {
  return { ...KILLED };
}

export async function interpretScenario(control: InterpretControl): Promise<InterpretResult> {
  const { deps, ctx } = control;
  for (const step of control.steps) {
    if (control.cancelReason() !== null) return killed();
    switch (step.op) {
      case 'emit':
        control.emit(substituteVars(step.event, ctx) as SessionEvent);
        break;
      case 'write_file': {
        const target = join(control.workdir, substituteVars(step.path, ctx) as string);
        await deps.fs.mkdir(dirname(target), { recursive: true });
        const content = substituteVars(step.content, ctx);
        const data = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
        await deps.fs.writeFile(target, data);
        break;
      }
      case 'sleep': {
        if (deps.clock.mono() >= control.getDeadlineMono()) {
          control.requestCancel('timeout');
          return killed();
        }
        await Promise.race([deps.sleep(step.ms), control.whenCancelled()]);
        if (control.cancelReason() === null && deps.clock.mono() >= control.getDeadlineMono()) {
          control.requestCancel('timeout');
        }
        if (control.cancelReason() !== null) return killed();
        break;
      }
      case 'exit':
        return { exit_code: step.code, signal: step.signal ?? null };
    }
  }
  return control.cancelReason() !== null ? killed() : { exit_code: 0, signal: null };
}
