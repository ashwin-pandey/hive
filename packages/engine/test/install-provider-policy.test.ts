import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { policyPaths } from '@orch/adapters/antigravity/policy-hook';
import type { Fs, RunRequest } from '@orch/core/ports';
import { antigravityPolicyKey, installProviderPolicy, removeProviderPolicy } from '../src/install-provider-policy';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';

const fs = { readFile: (p: string) => readFile(p, 'utf8'), writeFile: (p: string, d: string) => writeFile(p, d), mkdir: async (p: string, o?: { recursive?: boolean }) => { await mkdir(p, o); }, rm: (p: string, o?: { force?: boolean }) => rm(p, o) } as unknown as Fs;
const install = (accountConfigDir: string, workdir: string, policy = POLICY) => installProviderPolicy(fs, 'antigravity', { accountConfigDir, workdir, policy } as unknown as RunRequest);

const POLICY = {
  allowedTools: ['Read(./**)', 'Edit(./**)', 'Bash(git status)', 'Bash(git diff*)', 'Bash(npm test)', 'Bash(git merge orch/r-000001/run)'],
  disallowedTools: ['Edit(.git/**)', 'Edit(.env)', 'Read(.env)', 'Bash(git push*)', 'Bash(git commit*)', 'Bash(curl*)', 'Bash(rm *)'],
  settingsPath: '',
};

async function setup() {
  const acct = realpathSync(mkdtempSync(join(tmpdir(), 'agy-acct-')));
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'agy-work-')));
  mkdirSync(join(work, 'src'));
  await install(acct, work);
  const hook = policyPaths(acct).hookScript;
  const policyDir = policyPaths(acct).policyDir;
  const run = (toolName: string, args: Record<string, unknown>, cwd = work): Promise<{ decision: string; reason?: string }> =>
    new Promise((resolve, reject) => {
      const child = execFile(process.execPath, [hook, policyDir], (err, stdout) => {
        if (err) return reject(err);
        resolve(JSON.parse(stdout));
      });
      child.stdin!.end(JSON.stringify({ cwd, toolCall: { id: 't', name: toolName, args } }));
    });
  return { acct, work, run };
}

describe('antigravity policy hook: shell commands', () => {
  it('allows exact and prefix allow-list matches', async () => {
    const { run } = await setup();
    expect((await run('run_command', { CommandLine: 'git status' })).decision).toBe('allow');
    expect((await run('run_command', { CommandLine: 'git diff --stat' })).decision).toBe('allow');
    expect((await run('run_command', { CommandLine: 'npm test' })).decision).toBe('allow');
  });
  it('denies a command that is not on the allow list', async () => {
    const { run } = await setup();
    const r = await run('run_command', { CommandLine: 'ls -la' });
    expect(r.decision).toBe('deny');
    expect(r.reason).toContain('not on the allow list');
  });
  it('denies the deny list even when a wrapper would otherwise be fine', async () => {
    const { run } = await setup();
    for (const c of ['git push origin main', 'git commit -m x', 'curl https://example.com', 'rm -rf node_modules']) {
      expect((await run('run_command', { CommandLine: c })).decision).toBe('deny');
    }
  });
  it('denies a denied command hidden inside a compound command', async () => {
    const { run } = await setup();
    for (const c of ['git status && git push', 'npm test; curl http://x', 'git status | sh', 'echo $(git push)', 'git status\ngit push']) {
      expect((await run('run_command', { CommandLine: c })).decision).toBe('deny');
    }
  });
  it('denies a compound command even if every part looks allowed', async () => {
    const { run } = await setup();
    expect((await run('run_command', { CommandLine: 'git status && npm test' })).decision).toBe('deny');
  });
  it('denies shells, env and sudo as the first word', async () => {
    const { run } = await setup();
    for (const c of ['bash -c "git status"', 'sh script.sh', 'env git status', 'sudo ls', '/bin/bash x']) {
      expect((await run('run_command', { CommandLine: c })).decision).toBe('deny');
    }
  });
});

describe('antigravity policy hook: files', () => {
  it('allows reading and editing inside the workspace', async () => {
    const { run, work } = await setup();
    expect((await run('read_file', { Path: join(work, 'src', 'a.ts') })).decision).toBe('allow');
    expect((await run('write_file', { Path: join(work, 'src', 'a.ts') })).decision).toBe('allow');
    expect((await run('write_to_file', { TargetFile: 'src/new.ts' })).decision).toBe('allow');
    expect((await run('list_dir', { DirectoryPath: work })).decision).toBe('allow');
  });
  it('denies paths outside the workspace, including ../ and symlink escapes', async () => {
    const { run, work } = await setup();
    expect((await run('read_file', { Path: '/etc/passwd' })).decision).toBe('deny');
    expect((await run('write_file', { Path: '../escape.txt' })).decision).toBe('deny');
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'agy-out-')));
    symlinkSync(outside, join(work, 'link'));
    expect((await run('write_file', { Path: join(work, 'link', 'x.txt') })).decision).toBe('deny');
  });
  it('denies protected paths (.git, .env) for edits and reads', async () => {
    const { run, work } = await setup();
    expect((await run('write_file', { Path: join(work, '.git', 'config') })).decision).toBe('deny');
    expect((await run('write_file', { Path: join(work, '.env') })).decision).toBe('deny');
    expect((await run('read_file', { Path: join(work, '.env') })).decision).toBe('deny');
  });
  it('denies an edit without any target path', async () => {
    const { run } = await setup();
    expect((await run('write_file', {})).decision).toBe('deny');
  });
});

describe('antigravity policy hook: other tools and failure modes', () => {
  it('allows harmless control tools and denies everything else', async () => {
    const { run } = await setup();
    expect((await run('finish', {})).decision).toBe('allow');
    for (const t of ['search_web', 'read_url_content', 'browser_subagent', 'call_mcp_tool', 'invoke_subagent', 'generate_image', 'send_command_input', 'schedule', 'made_up_tool']) {
      expect((await run(t, {})).decision).toBe('deny');
    }
  });
  it('denies when there is no policy for the workspace (fail closed)', async () => {
    const { run } = await setup();
    const other = realpathSync(mkdtempSync(join(tmpdir(), 'agy-other-')));
    const r = await run('run_command', { CommandLine: 'git status' }, other);
    expect(r.decision).toBe('deny');
    expect(r.reason).toContain('no policy');
  });
  it('denies on malformed input', async () => {
    const { acct } = await setup();
    const out = await new Promise<string>((resolve) => {
      const child = execFile(process.execPath, [policyPaths(acct).hookScript, policyPaths(acct).policyDir], (_e, stdout) => resolve(String(stdout)));
      child.stdin!.end('not json');
    });
    expect(JSON.parse(out).decision).toBe('deny');
  });
});

describe('installProviderPolicy (antigravity)', () => {
  it('writes the hook, hooks.json with a PreToolUse command, and a per-workspace policy; removeProviderPolicy deletes the policy', async () => {
    const { acct, work } = await setup();
    const p = policyPaths(acct);
    expect(existsSync(p.hookScript)).toBe(true);
    const hooks = JSON.parse(readFileSync(p.hooksJson, 'utf8'));
    const entry = hooks['hive-policy'].PreToolUse[0];
    expect(entry.matcher).toBe('*');
    expect(entry.hooks[0].command).toContain(p.hookScript);
    expect(entry.hooks[0].command).toContain('"decision":"deny"'); // fallback when node fails
    const file = join(p.policyDir, antigravityPolicyKey(work) + '.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ allow: POLICY.allowedTools, deny: POLICY.disallowedTools });
    await removeProviderPolicy(fs, 'antigravity', { accountConfigDir: acct, workdir: work });
    expect(existsSync(file)).toBe(false);
  });
  it('refuses a folder path with shell-special characters, so the session does not start', async () => {
    const work = realpathSync(mkdtempSync(join(tmpdir(), 'agy-work-')));
    await expect(install('/tmp/a"b$c', work)).rejects.toThrow('unsafe path');
  });
  it('installs nothing for Claude and the fake provider', async () => {
    const acct = realpathSync(mkdtempSync(join(tmpdir(), 'agy-acct-')));
    const req = { accountConfigDir: acct, workdir: acct, policy: POLICY } as unknown as RunRequest;
    await installProviderPolicy(fs, 'claude_code', req);
    await installProviderPolicy(fs, 'fake', req);
    expect(existsSync(policyPaths(acct).hooksJson)).toBe(false);
  });
});

describe('installProviderPolicy (codex)', () => {
  it('writes a rules file in the account folder that forbids the denied command prefixes', async () => {
    const acct = realpathSync(mkdtempSync(join(tmpdir(), 'codex-acct-')));
    await installProviderPolicy(fs, 'codex', { accountConfigDir: acct, workdir: acct, policy: POLICY } as unknown as RunRequest);
    const rules = readFileSync(join(acct, 'rules', 'hive.rules'), 'utf8');
    expect(rules).toContain('prefix_rule(pattern = ["git", "push"], decision = "forbidden"');
    expect(rules).toContain('prefix_rule(pattern = ["curl"], decision = "forbidden"');
    expect(rules).not.toContain('Edit');
  });
});
