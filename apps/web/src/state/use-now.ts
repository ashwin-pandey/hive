import { useEffect, useState } from 'react';

export function useNow(opts?: { intervalMs?: number; now?: () => number }): number {
  const intervalMs = opts?.intervalMs ?? 1000;
  const now = opts?.now ?? (() => Date.now());
  const [value, setValue] = useState(() => now());

  useEffect(() => {
    const id = setInterval(() => setValue(now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, now]);

  return value;
}
