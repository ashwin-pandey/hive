import type { Caps, GuardFacts, Machine, Transition } from './ports';
import { evalGuard } from './eval-guard';

/**
 * Returns the first transition for (from, event) whose guard is true, in file order.
 * A null guard is always true. Guards are evaluated lazily; an unknown guard that is reached throws.
 * Returns null when no matching transition has a true guard. Pure: no I/O.
 */
export function selectTransition(machine: Machine, from: string, event: string, f: GuardFacts, caps: Caps): Transition | null {
  for (const entry of machine.transitions) {
    if (entry.from !== from || entry.event !== event) continue;
    if (evalGuard(entry.guard, f, caps)) return entry;
  }
  return null;
}
