import type { SessionEvent } from '@orch/core/ports';

export type FakeStep =
  | { op: 'emit'; event: SessionEvent }
  | { op: 'write_file'; path: string; content: object | string }   // arrays are objects
  | { op: 'sleep'; ms: number }
  | { op: 'exit'; code: number | null; signal?: string | null };

type Obj = Record<string, unknown>;

function isObject(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** True when every key of `o` is in `allowed` and every key in `required` is present. */
function shapeOk(o: Obj, required: readonly string[], optional: readonly string[] = []): boolean {
  const allowed = new Set([...required, ...optional]);
  for (const k of Object.keys(o)) {
    if (!allowed.has(k)) return false;
  }
  return required.every((k) => Object.prototype.hasOwnProperty.call(o, k));
}

function fail(line: number, msg: string): never {
  throw new Error(`bad_scenario: line ${line}: ${msg}`);
}

function parseStep(obj: Obj, line: number): FakeStep {
  switch (obj.op) {
    case 'emit': {
      const event = obj.event;
      if (!shapeOk(obj, ['op', 'event']) || !isObject(event) || typeof event.type !== 'string') {
        return fail(line, 'invalid emit step');
      }
      return { op: 'emit', event: event as unknown as SessionEvent };
    }
    case 'write_file': {
      const { path, content } = obj;
      if (!shapeOk(obj, ['op', 'path', 'content'])
        || typeof path !== 'string' || path === ''
        || !(typeof content === 'string' || typeof content === 'object' && content !== null)) {
        return fail(line, 'invalid write_file step');
      }
      if (path.startsWith('/') || path.split('/').includes('..')) {
        return fail(line, 'unsafe path');
      }
      return { op: 'write_file', path, content: content as object | string };
    }
    case 'sleep': {
      const ms = obj.ms;
      if (!shapeOk(obj, ['op', 'ms']) || typeof ms !== 'number' || !Number.isInteger(ms) || ms < 1) {
        return fail(line, 'invalid sleep step');
      }
      return { op: 'sleep', ms };
    }
    case 'exit': {
      const { code, signal } = obj;
      if (!shapeOk(obj, ['op', 'code'], ['signal'])
        || !(code === null || (typeof code === 'number' && Number.isInteger(code)))
        || !(signal === undefined || signal === null || typeof signal === 'string')) {
        return fail(line, 'invalid exit step');
      }
      const step: FakeStep = { op: 'exit', code };
      if (Object.prototype.hasOwnProperty.call(obj, 'signal')) step.signal = signal as string | null;
      return step;
    }
    default:
      return fail(line, 'unknown op');
  }
}

/** Parses a fake scenario file (one JSON step per line). Throws Error('bad_scenario: line N: ...') on invalid input. */
export function parseScenario(text: string): FakeStep[] {
  const steps: FakeStep[] = [];
  const lines: number[] = [];
  const rawLines = text.split('\n');
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    if (raw.trim() === '') continue;
    const line = i + 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fail(line, 'not valid JSON');
    }
    if (!isObject(parsed)) return fail(line, 'step must be an object');
    steps.push(parseStep(parsed, line));
    lines.push(line);
  }
  for (let i = 0; i < steps.length - 1; i++) {
    if (steps[i].op === 'exit') return fail(lines[i], 'exit must be the last step');
  }
  return steps;
}
