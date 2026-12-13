import { describe, expect, it } from 'vitest';
import type { Fs, Policy } from '@orch/core/ports';
import { writePolicyFile } from '../src/write-policy-file';

const PATH = '/Users/dev/.orch/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json';
const POLICY: Policy = {
  allowedTools: ['Read(./**)', 'Bash(pnpm typecheck)'],
  disallowedTools: ['Edit(.git)'],
  settingsPath: PATH,
  settingsJson: { permissions: { allow: ['Read(./**)', 'Bash(pnpm typecheck)'], deny: ['Edit(.git)'] } },
};

function recorder(failOn?: string) {
  const calls: string[] = [];
  const files = new Map<string, string>();
  const fail = (op: string) => {
    if (failOn === op) throw new Error(`${op} failed`);
  };
  const fs = {
    mkdir: async (p: string, o?: { recursive?: boolean }) => {
      calls.push(`mkdir ${p} ${JSON.stringify(o)}`);
      fail('mkdir');
    },
    writeFile: async (p: string, d: string) => {
      calls.push(`writeFile ${p}`);
      fail('writeFile');
      files.set(p, d);
    },
    rename: async (a: string, b: string) => {
      calls.push(`rename ${a} ${b}`);
      fail('rename');
      files.set(b, files.get(a) ?? '');
      files.delete(a);
    },
  } as unknown as Fs;
  return { fs, calls, files };
}

describe('writePolicyFile', () => {
  it('creates the directory, writes the tmp file, then renames it over the target', async () => {
    const r = recorder();
    await writePolicyFile(r.fs, POLICY);
    expect(r.calls).toEqual([
      'mkdir /Users/dev/.orch/runs/r-4kx9m2/policy {"recursive":true}',
      `writeFile ${PATH}.tmp`,
      `rename ${PATH}.tmp ${PATH}`,
    ]);
  });

  it('writes only settingsJson, two-space indented, with one trailing newline', async () => {
    const r = recorder();
    await writePolicyFile(r.fs, POLICY);
    expect(r.files.get(PATH)).toBe(JSON.stringify(POLICY.settingsJson, null, 2) + '\n');
    expect(r.files.get(PATH)).toBe(
      '{\n  "permissions": {\n    "allow": [\n      "Read(./**)",\n      "Bash(pnpm typecheck)"\n    ],\n    "deny": [\n      "Edit(.git)"\n    ]\n  }\n}\n',
    );
    expect(r.files.has(PATH + '.tmp')).toBe(false);
  });

  it('writing the same policy twice gives identical content', async () => {
    const r = recorder();
    await writePolicyFile(r.fs, POLICY);
    const first = r.files.get(PATH);
    await writePolicyFile(r.fs, POLICY);
    expect(r.files.get(PATH)).toBe(first);
  });

  it('rejects with the original error and does not rename when the write fails', async () => {
    const r = recorder('writeFile');
    await expect(writePolicyFile(r.fs, POLICY)).rejects.toThrow('writeFile failed');
    expect(r.calls.some((c) => c.startsWith('rename'))).toBe(false);
  });

  it('rejects when mkdir fails and writes nothing', async () => {
    const r = recorder('mkdir');
    await expect(writePolicyFile(r.fs, POLICY)).rejects.toThrow('mkdir failed');
    expect(r.calls).toHaveLength(1);
  });
});
