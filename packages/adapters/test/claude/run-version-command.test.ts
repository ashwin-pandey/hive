import { chmodSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClaudeAdapterConfig } from '@orch/core/ports';
import { runVersionCommand } from '../../src/claude/run-version-command';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orch-version-')));
function script(name: string, body: string, mode = 0o755): ClaudeAdapterConfig {
  const bin = join(dir, name);
  writeFileSync(bin, `#!${process.execPath}\n${body}\n`);
  chmodSync(bin, mode);
  return { claudeBin: bin, path: '/usr/bin:/bin', home: dir, scratchDir: dir, killGraceMs: 100 };
}

describe('runVersionCommand', () => {
  it('returns the first x.y.z in stdout', async () => {
    const cfg = script('ok', "console.log('2.1.346 (Claude Code)');");
    expect(await runVersionCommand(cfg, '/acct')).toEqual({ ok: true, version: '2.1.346' });
  });
  it('runs with --version and the CLAUDE_CONFIG_DIR of the account', async () => {
    const cfg = script('args', "console.log(process.argv.slice(2).join(' ') === '--version' && process.env.CLAUDE_CONFIG_DIR === '/acct' ? '9.8.7' : 'wrong');");
    expect(await runVersionCommand(cfg, '/acct')).toEqual({ ok: true, version: '9.8.7' });
  });
  it('gives error when stdout has no version number', async () => {
    const r = await runVersionCommand(script('nov', "console.log('hello');"), '/acct');
    expect(r).toMatchObject({ ok: false, code: 'error' });
  });
  it('gives error with the stderr text when the command exits non-zero', async () => {
    const r = await runVersionCommand(script('bad', "console.error('broken install'); process.exit(2);"), '/acct');
    expect(r).toEqual({ ok: false, code: 'error', message: 'broken install' });
  });
  it('gives not_installed for a missing executable and for one that is not executable', async () => {
    const missing = await runVersionCommand({ ...script('x', ''), claudeBin: join(dir, 'no-such-claude') }, '/acct');
    expect(missing).toMatchObject({ ok: false, code: 'not_installed' });
    const noexec = await runVersionCommand(script('noexec', "console.log('1.2.3');", 0o644), '/acct');
    expect(noexec).toMatchObject({ ok: false, code: 'not_installed' });
  });
  it('gives timeout when the command runs longer than the timeout', async () => {
    const r = await runVersionCommand(script('slow', 'setInterval(() => {}, 1000);'), '/acct', 300);
    expect(r).toMatchObject({ ok: false, code: 'timeout' });
  });
});
