import type { AdapterDeps } from '@orch/core/ports';
import { TIMEOUT_POLL_MS } from '../constants';

/**
 * Polls a monotonic deadline once per `pollMs` and calls `onExpire` exactly once
 * when `clock.mono()` reaches the deadline. The deadline can be moved later
 * with `setDeadlineMono` (used to extend deadlines after a sleep gap).
 */
export class DeadlineWatch {
  private deadline: number;
  private fired = false;
  private stopped = false;
  private readonly clock: Pick<AdapterDeps['clock'], 'mono'>;
  private readonly onExpire: () => void;
  private readonly handle: { stop(): void };

  constructor(
    clock: Pick<AdapterDeps['clock'], 'mono'>,
    every: AdapterDeps['every'],
    timeoutMs: number,
    onExpire: () => void,
    pollMs: number = TIMEOUT_POLL_MS,
  ) {
    this.clock = clock;
    this.onExpire = onExpire;
    this.deadline = clock.mono() + timeoutMs;
    this.handle = every(pollMs, () => this.tick());
  }

  getDeadlineMono(): number {
    return this.deadline;
  }

  setDeadlineMono(v: number): void {
    this.deadline = v;
  }

  stop(): void {
    this.stopped = true;
    this.handle.stop();
  }

  private tick(): void {
    if (this.fired || this.stopped) return;
    if (this.clock.mono() < this.deadline) return;
    this.fired = true;
    this.handle.stop();
    this.onExpire();
  }
}
