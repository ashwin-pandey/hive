import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseScenario } from '../../src/fake/parse-scenario';

const dir = new URL('../../fixtures/fake-scenarios/', import.meta.url);
const INIT = '{"op":"emit","event":{"type":"stderr","text":"x"}}';

describe('parseScenario', () => {
  it('parses every shipped scenario file; each non-blank line becomes one step', () => {
    const names = readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
    expect(names.length).toBe(8);
    for (const f of names) {
      const text = readFileSync(new URL(f, dir), 'utf8');
      expect(parseScenario(text).length).toBe(text.split('\n').filter((l) => l.trim() !== '').length);
    }
  });
  it('returns the typed steps of the crash scenario', () => {
    const steps = parseScenario(readFileSync(new URL('crash.jsonl', dir), 'utf8'));
    expect(steps.map((s) => s.op)).toEqual(['emit', 'emit', 'emit', 'exit']);
    expect(steps[3]).toEqual({ op: 'exit', code: null, signal: 'SIGSEGV' });
  });
  it('accepts write_file with a string, an object and an array, sleep, and exit without signal', () => {
    const steps = parseScenario('{"op":"write_file","path":"a/b.txt","content":"hi"}\n\n{"op":"write_file","path":"c.json","content":{"k":1}}\n{"op":"write_file","path":"d.json","content":[1]}\n{"op":"sleep","ms":1}\n{"op":"exit","code":0}\n');
    expect(steps).toEqual([
      { op: 'write_file', path: 'a/b.txt', content: 'hi' }, { op: 'write_file', path: 'c.json', content: { k: 1 } }, { op: 'write_file', path: 'd.json', content: [1] },
      { op: 'sleep', ms: 1 }, { op: 'exit', code: 0 },
    ]);
  });
  it('returns an empty list for an empty file', () => {
    expect(parseScenario('')).toEqual([]);
    expect(parseScenario('\n\n')).toEqual([]);
  });
  it('rejects a line that is not JSON, naming the 1-based line number (blank lines count)', () => {
    expect(() => parseScenario(INIT + '\n\n{oops\n')).toThrow('bad_scenario: line 3: not valid JSON');
  });
  it('rejects a step that is not an object or has an unknown op', () => {
    expect(() => parseScenario('[1]')).toThrow('bad_scenario: line 1: step must be an object');
    expect(() => parseScenario('{"op":"jump"}')).toThrow('bad_scenario: line 1: unknown op');
  });
  it('rejects malformed steps of each op', () => {
    expect(() => parseScenario('{"op":"emit"}')).toThrow('bad_scenario: line 1: invalid emit step');
    expect(() => parseScenario('{"op":"emit","event":{"text":"no type"}}')).toThrow('invalid emit step');
    expect(() => parseScenario('{"op":"emit","event":{"type":"stderr"},"extra":1}')).toThrow('invalid emit step');
    expect(() => parseScenario('{"op":"sleep","ms":0}')).toThrow('bad_scenario: line 1: invalid sleep step');
    expect(() => parseScenario('{"op":"sleep","ms":1.5}')).toThrow('invalid sleep step');
    expect(() => parseScenario('{"op":"exit","code":"0"}')).toThrow('bad_scenario: line 1: invalid exit step');
    expect(() => parseScenario('{"op":"write_file","path":"a","content":null}')).toThrow('invalid write_file step');
    expect(() => parseScenario('{"op":"write_file","path":"","content":"x"}')).toThrow('invalid write_file step');
  });
  it('rejects absolute paths and paths with a .. segment, but allows names that merely contain dots', () => {
    expect(() => parseScenario('{"op":"write_file","path":"/etc/x","content":"x"}')).toThrow('bad_scenario: line 1: unsafe path');
    expect(() => parseScenario('{"op":"write_file","path":"a/../b","content":"x"}')).toThrow('unsafe path');
    expect(() => parseScenario('{"op":"write_file","path":"../b","content":"x"}')).toThrow('unsafe path');
    expect(parseScenario('{"op":"write_file","path":"a..b/.orch/out.json","content":"x"}').length).toBe(1);
  });
  it('rejects an exit step that is not the last step, naming the exit line', () => {
    expect(() => parseScenario('{"op":"exit","code":0}\n' + INIT)).toThrow('bad_scenario: line 1: exit must be the last step');
  });
});
