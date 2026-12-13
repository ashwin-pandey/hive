import { describe, expect, it } from 'vitest';
import type { ExecResult } from '@orch/core/ports';
import { classifyExecResult } from '../src/classify-exec-result';

const res = (over: Partial<ExecResult> = {}): ExecResult => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, truncated: false, durationMs: 10, ...over });
const classify = (expectValue: Parameters<typeof classifyExecResult>[0]['expect'], result: ExecResult, timeoutS = 60, maxOutputBytes = 1048576) =>
  classifyExecResult({ expect: expectValue, timeoutS, maxOutputBytes, result });
const regexMessage = (p: string): string => { try { new RegExp(p, 'm'); } catch (e) { return (e as Error).message; } return ''; };

describe('classifyExecResult (spec examples 16 to 24)', () => {
  it('16: exit 0 passes with no markers', () => {
    expect(classify({ exit: 0 }, res({ stdout: 'ok 3 tests\n' }))).toEqual({ status: 'pass', markers: [] });
  });
  it('17: wrong exit code fails', () => {
    expect(classify({ exit: 0 }, res({ exitCode: 1, stdout: 'FAIL a\n', stderr: 'boom\n' }))).toEqual({ status: 'fail', markers: ['[expected exit 0, got 1]'] });
  });
  it('18: a timeout', () => {
    expect(classify({ exit: 0 }, res({ exitCode: null, signal: 'SIGTERM', timedOut: true }))).toEqual({ status: 'timeout', markers: ['[timed out after 60s]'] });
  });
  it('19: missing stdout_contains fails (exit defaults to 0)', () => {
    expect(classify({ stdout_contains: 'PASS' }, res({ stdout: 'all fine\n' }))).toEqual({ status: 'fail', markers: ['[stdout does not contain "PASS"]'] });
  });
  it('20: a regex that does not compile is an error', () => {
    expect(classify({ stdout_regex: '(' }, res({ stdout: 'x\n' }))).toEqual({ status: 'error', markers: [`[invalid stdout_regex: ${regexMessage('(')}]`] });
  });
  it('22: killed by a signal that is not our timeout', () => {
    expect(classify({ exit: 0 }, res({ exitCode: null, signal: 'SIGKILL', stdout: 'partial\n' }))).toEqual({ status: 'error', markers: ['[killed by signal SIGKILL]'] });
  });
  it('23: an expected non-zero exit passes', () => {
    expect(classify({ exit: 2 }, res({ exitCode: 2, stdout: 'bad input\n' }))).toEqual({ status: 'pass', markers: [] });
  });
  it('24: stdout_regex uses the m flag', () => {
    expect(classify({ exit: 0, stdout_regex: '^total: [0-9]+$' }, res({ stdout: 'x\ntotal: 12\n' }))).toEqual({ status: 'pass', markers: [] });
  });
});

describe('classifyExecResult (more rules)', () => {
  it('a regex with no match fails and names the pattern', () => {
    expect(classify({ stdout_regex: '^total: [0-9]+$' }, res({ stdout: 'total: x\n' }))).toEqual({ status: 'fail', markers: ['[stdout does not match /^total: [0-9]+$/]'] });
  });
  it('cuts the text in markers to 100 characters', () => {
    const long = 'z'.repeat(150);
    expect(classify({ stdout_contains: long }, res()).markers).toEqual([`[stdout does not contain "${'z'.repeat(100)}"]`]);
    expect(classify({ stdout_regex: 'q'.repeat(150) }, res()).markers).toEqual([`[stdout does not match /${'q'.repeat(100)}/]`]);
  });
  it('failed expectations accumulate in order: exit, contains, regex', () => {
    expect(classify({ exit: 0, stdout_contains: 'A', stdout_regex: 'B' }, res({ exitCode: 3, stdout: 'zzz' }))).toEqual({
      status: 'fail',
      markers: ['[expected exit 0, got 3]', '[stdout does not contain "A"]', '[stdout does not match /B/]'],
    });
  });
  it('the first failing step decides the status: a bad exit code plus an invalid regex is still fail', () => {
    const out = classify({ exit: 0, stdout_regex: '(' }, res({ exitCode: 1 }));
    expect(out.status).toBe('fail');
    expect(out.markers).toEqual(['[expected exit 0, got 1]', `[invalid stdout_regex: ${regexMessage('(')}]`]);
  });
  it('a timeout wins over everything else and keeps only its marker', () => {
    expect(classify({ exit: 0, stdout_contains: 'A' }, res({ exitCode: 1, timedOut: true }), 5)).toEqual({ status: 'timeout', markers: ['[timed out after 5s]'] });
  });
  it('a signal kill is checked after the timeout and before the expectations', () => {
    expect(classify({ stdout_contains: 'A' }, res({ exitCode: null, signal: 'SIGSEGV' }))).toEqual({ status: 'error', markers: ['[killed by signal SIGSEGV]'] });
  });
  it('contains is a case sensitive substring of the full stdout', () => {
    expect(classify({ stdout_contains: 'pass' }, res({ stdout: 'PASS' })).status).toBe('fail');
    expect(classify({ stdout_contains: 'ASS' }, res({ stdout: 'PASS' })).status).toBe('pass');
  });
  it('adds the truncation marker last, for any status', () => {
    expect(classify({ exit: 0 }, res({ truncated: true }), 60, 2048)).toEqual({ status: 'pass', markers: ['[output truncated at 2048 bytes]'] });
    expect(classify({ exit: 0 }, res({ exitCode: 1, truncated: true }), 60, 2048).markers).toEqual(['[expected exit 0, got 1]', '[output truncated at 2048 bytes]']);
    expect(classify({ exit: 0 }, res({ exitCode: null, timedOut: true, truncated: true }), 9, 100).markers).toEqual(['[timed out after 9s]', '[output truncated at 100 bytes]']);
  });
});
