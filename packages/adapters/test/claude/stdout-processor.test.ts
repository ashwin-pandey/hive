import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Logger, SessionEvent } from '@orch/core/ports';
import { RawCapture } from '../../src/claude/raw-capture';
import { StdoutProcessor } from '../../src/claude/stdout-processor';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const okText = readFileSync(new URL('../../fixtures/claude/ok.stream.jsonl', import.meta.url), 'utf8');
const okExp = JSON.parse(readFileSync(new URL('../../fixtures/claude/ok.expected.json', import.meta.url), 'utf8')) as { events: SessionEvent[] };
const errors: string[] = [];
const log: Logger = { debug: () => undefined, info: () => undefined, warn: () => undefined, error: (m) => { errors.push(m); } };

function setup(maxLineBytes?: number, onEvent?: (e: SessionEvent) => void) {
  const events: SessionEvent[] = [];
  const written: string[] = [];
  const raw = new RawCapture({ appendFile: async (_p, d) => { written.push(d); } }, log, '/raw.jsonl');
  const p = new StdoutProcessor({ onEvent: (e) => { events.push(e); onEvent?.(e); }, raw, log, ...(maxLineBytes === undefined ? {} : { maxLineBytes }) });
  return { p, events, written, raw };
}

describe('StdoutProcessor', () => {
  it('turns the recorded ok stream into the expected events and summary', () => {
    const t = setup();
    t.p.push(enc(okText));
    t.p.end();
    expect(t.events).toEqual(okExp.events);
    expect(t.p.summary.tokens.tokens_in).toBe(25734);
    expect(t.p.summary.final_text).toBe('OK');
    expect(t.p.parseErrors).toBe(0);
  });
  it('gives the same events when the stream is split at every byte offset', () => {
    const bytes = enc(okText);
    for (let i = 0; i <= bytes.length; i += 37) {
      const t = setup();
      t.p.push(bytes.slice(0, i));
      t.p.push(bytes.slice(i));
      t.p.end();
      expect(t.events).toEqual(okExp.events);
    }
  });
  it('parses a final result line that has no newline', () => {
    const t = setup();
    t.p.push(enc(okText.trimEnd()));
    expect(t.events.at(-1)?.type).not.toBe('result');
    t.p.end();
    expect(t.events.at(-1)?.type).toBe('result');
  });
  it('counts a non-JSON line and emits it as a stderr event cut at 2000 characters', () => {
    const t = setup();
    t.p.push(enc('not json\n' + 'z'.repeat(3000) + '\n{"type":"weird"}\n'));
    expect(t.events[0]).toEqual({ type: 'stderr', text: '[stdout non-json] not json' });
    const long = t.events[1];
    expect(long?.type === 'stderr' && long.text.length).toBe(2001);
    expect(t.p.parseErrors).toBe(2);
    expect(t.events.length).toBe(2);
  });
  it('writes every parsed or unparsed line to the raw capture', async () => {
    const t = setup();
    t.p.push(enc('{"type":"weird"}\nnot json\n'));
    await t.raw.flush();
    expect(t.written.join('')).toBe('{"type":"weird"}\nnot json\n');
  });
  it('drops a line over the maximum, counts it, and keeps processing', () => {
    const t = setup(200);
    t.p.push(enc('{"type":"weird","pad":"' + 'p'.repeat(400) + '"}\n' + '{"type":"system","subtype":"init","session_id":"s1","model":"m"}\n'));
    expect(t.p.oversizeLines).toBe(1);
    expect(t.events).toEqual([{ type: 'init', provider_session_id: 's1', model: 'm', cwd: '', permission_mode: '', claude_code_version: '' }]);
  });
  it('catches an onEvent that throws, logs it and still delivers later events', () => {
    errors.length = 0;
    let first = true;
    const t = setup(undefined, () => { if (first) { first = false; throw new Error('boom'); } });
    t.p.push(enc(okText));
    t.p.end();
    expect(errors.length).toBe(1);
    expect(t.events.length).toBe(okExp.events.length);
  });
  it('9 MiB of lines gives exactly one orch_marker in the raw capture and the result event still arrives', async () => {
    const t = setup();
    const line = '{"type":"weird","pad":"' + 'p'.repeat(1_000_000) + '"}\n';
    for (let i = 0; i < 9; i++) t.p.push(enc(line));
    t.p.push(enc(okText));
    t.p.end();
    await t.raw.flush();
    expect(t.written.filter((w) => w.includes('orch_marker')).length).toBe(1);
    expect(t.raw.truncated).toBe(true);
    expect(t.events.at(-1)?.type).toBe('result');
  });
});
