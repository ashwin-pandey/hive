import { describe, expect, it } from 'vitest';
import { ContractError } from '../src/contract-error';
import { VerdictError } from '../src/verdict-error';
import type { CheckResultInput } from '../src/check-result-input';

describe('ContractError', () => {
  it('is an Error that keeps the error list', () => {
    const e = new ContractError(['$.checks: fewer than 1 items', '$.scope: missing']);
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(ContractError);
    expect(e.name).toBe('ContractError');
    expect(e.errors).toEqual(['$.checks: fewer than 1 items', '$.scope: missing']);
    expect(e.message).toBe('invalid contract: $.checks: fewer than 1 items; $.scope: missing');
  });

  it('accepts an empty list', () => {
    const e = new ContractError([]);
    expect(e.errors).toEqual([]);
    expect(e.message).toBe('invalid contract: ');
  });
});

describe('VerdictError', () => {
  it('is an Error that keeps the error list', () => {
    const e = new VerdictError(['$.verdict: invalid']);
    expect(e).toBeInstanceOf(Error);
    expect(e).toBeInstanceOf(VerdictError);
    expect(e).not.toBeInstanceOf(ContractError);
    expect(e.name).toBe('VerdictError');
    expect(e.errors).toEqual(['$.verdict: invalid']);
    expect(e.message).toBe('invalid verdict: $.verdict: invalid');
  });
});

describe('CheckResultInput', () => {
  it('describes one check row without the engine-added columns', () => {
    const row: CheckResultInput = { kind: 'scope', check_id: 'scope', label: 'Scope check', status: 'pass', exit_code: null, duration_ms: 0, output_tail: 'no changed files' };
    expect(Object.keys(row).sort()).toEqual(['check_id', 'duration_ms', 'exit_code', 'kind', 'label', 'output_tail', 'status']);
  });
});
