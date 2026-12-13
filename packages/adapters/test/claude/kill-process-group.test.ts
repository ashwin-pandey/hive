import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { killProcessGroup } from '../../src/claude/kill-process-group';

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function waitUntil(pred: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!pred() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
}
// Parent starts one grandchild in the same group, prints its pid, then both stay alive.
const PARENT = `const {spawn}=require('child_process');const g=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});console.log(g.pid);setInterval(()=>{},1000);`;

describe('killProcessGroup', () => {
  it('signals the whole group: the child and its grandchild die, and it returns true', async () => {
    const child = spawn(process.execPath, ['-e', PARENT], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const gpid = await new Promise<number>((resolve) => child.stdout.once('data', (d: Buffer) => resolve(Number(String(d).trim()))));
    const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
    expect(alive(gpid)).toBe(true);
    expect(killProcessGroup(child.pid as number, 'SIGTERM')).toBe(true);
    await closed;
    await waitUntil(() => !alive(gpid));
    expect(alive(gpid)).toBe(false);
  });
  it('SIGKILL ends a child that ignores SIGTERM', async () => {
    const child = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{});console.log('ready');setInterval(()=>{},1000)"], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
    await new Promise<void>((resolve) => child.stdout.once('data', () => resolve()));
    const closed = new Promise<string | null>((resolve) => child.once('close', (_c, signal) => resolve(signal)));
    killProcessGroup(child.pid as number, 'SIGTERM');
    await new Promise((r) => setTimeout(r, 150));
    expect(alive(child.pid as number)).toBe(true);
    expect(killProcessGroup(child.pid as number, 'SIGKILL')).toBe(true);
    expect(await closed).toBe('SIGKILL');
  });
  it('returns false and does not throw when the group does not exist', async () => {
    const child = spawn(process.execPath, ['-e', '0'], { detached: true, stdio: 'ignore' });
    await new Promise<void>((resolve) => child.once('close', () => resolve()));
    await waitUntil(() => !alive(child.pid as number));
    expect(killProcessGroup(child.pid as number, 'SIGKILL')).toBe(false);
  });
  it('refuses pids that could signal our own or every group: 0, 1, negative, fractional, NaN', () => {
    for (const pid of [0, 1, -1, -5, 1.5, Number.NaN]) expect(killProcessGroup(pid, 'SIGTERM')).toBe(false);
  });
});
