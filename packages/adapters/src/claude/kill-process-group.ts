/**
 * Signal a detached child's whole process group so grandchildren die too.
 * Never throws; returns false when nothing was signalled.
 */
export function killProcessGroup(pid: number, signal: 'SIGTERM' | 'SIGKILL'): boolean {
  if (!Number.isInteger(pid) || pid <= 1) {
    return false;
  }
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}
