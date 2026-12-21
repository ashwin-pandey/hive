import { describe, it, expect } from 'vitest';
import { createNodeExec } from '../../src/exec/node-exec';

const NODE = process.execPath;
const ENV = { PATH: process.env.PATH ?? '/usr/bin:/bin' };
const exec = createNodeExec();
const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function dead(pid: number): Promise<boolean> {
  for (let i = 0; i < 100; i++) {
    try { process.kill(pid, 0); } catch { return true; }
    await sleepMs(30);
  }
  return false;
}

describe('createNodeExec', () => {
  it('captures stdout, exit code 0 and reports no timeout', async () => {
    const r = await exec.run([NODE, '-e', 'process.stdout.write("hi\\n")'], { env: ENV });
    expect(r.exitCode).toBe(0);
    expect(r.signal).toBeNull();
    expect(r.stdout).toBe('hi\n');
    expect(r.stderr).toBe('');
    expect(r.timedOut).toBe(false);
    expect(r.truncated).toBe(false);
    expect(r.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('does not reject for a non-zero exit and captures stderr', async () => {
    const r = await exec.run([NODE, '-e', 'process.stderr.write("bad"); process.exit(3)'], { env: ENV });
    expect(r.exitCode).toBe(3);
    expect(r.stderr).toBe('bad');
  });

  it('inherits nothing: only the given env reaches the child', async () => {
    process.env.IN100_PARENT_ONLY = 'secret';
    try {
      const r = await exec.run([NODE, '-e', 'process.stdout.write(JSON.stringify([process.env.IN100_PARENT_ONLY ?? null, process.env.FOO ?? null]))'], { env: { ...ENV, FOO: '1' } });
      expect(JSON.parse(r.stdout)).toEqual([null, '1']);
    } finally {
      delete process.env.IN100_PARENT_ONLY;
    }
  });

  it('runs in cwd and feeds stdin; closed stdin ends a reader at once', async () => {
    const up = 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(s.toUpperCase()+"|"+process.cwd()))';
    const a = await exec.run([NODE, '-e', up], { env: ENV, stdin: 'abc', cwd: '/' });
    expect(a.stdout).toBe('ABC|/');
    const b = await exec.run([NODE, '-e', up], { env: ENV });
    expect(b.stdout).toBe('|' + process.cwd());
  });

  it('reports a signal death as exitCode null with the signal name', async () => {
    const r = await exec.run([NODE, '-e', 'process.kill(process.pid, "SIGKILL")'], { env: ENV });
    expect(r.exitCode).toBeNull();
    expect(r.signal).toBe('SIGKILL');
  });

  it('keeps only maxOutputBytes per stream and sets truncated', async () => {
    const r = await exec.run([NODE, '-e', 'process.stdout.write("x".repeat(100))'], { env: ENV, maxOutputBytes: 10 });
    expect(r.stdout).toBe('x'.repeat(10));
    expect(r.truncated).toBe(true);
  });

  it('on timeout signals the whole process group: the grandchild dies too', async () => {
    const script = 'const c=require("child_process").spawn("sleep",["30"],{stdio:"ignore"});process.stdout.write(String(c.pid)+"\\n");setInterval(()=>{},1000)';
    // The timeout must outlast a cold node start under load, or no pid is printed before it fires.
    const r = await exec.run([NODE, '-e', script], { env: ENV, timeoutMs: 3000 });
    expect(r.timedOut).toBe(true);
    expect(r.exitCode).toBeNull();
    expect(r.signal).toBe('SIGTERM');
    const pid = Number(r.stdout.trim());
    expect(pid).toBeGreaterThan(1);
    expect(await dead(pid)).toBe(true);
  });

  it('after the child closes, orphans left in its group are killed', async () => {
    const script = 'const c=require("child_process").spawn("sleep",["30"],{stdio:"ignore"});c.unref();process.stdout.write(String(c.pid))';
    const r = await exec.run([NODE, '-e', script], { env: ENV });
    expect(r.exitCode).toBe(0);
    expect(await dead(Number(r.stdout.trim()))).toBe(true);
  });

  it('rejects when the program cannot be spawned', async () => {
    await expect(exec.run(['/nonexistent/in100-binary'], { env: ENV })).rejects.toBeInstanceOf(Error);
  });
});
