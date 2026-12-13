import type { GraphNode } from '../types';
import { detectCycles } from './detect-cycles';

/**
 * Groups the task graph into waves that can run in parallel. Wave 0 holds the nodes with no
 * in-graph dependency; wave k holds the nodes whose in-graph dependencies all sit in earlier waves.
 * Dependencies on unknown numbers are ignored. Each wave is sorted ascending.
 * If the graph has a cycle, returns the cycles reported by `detectCycles` and no waves.
 * Pure: never mutates `nodes`.
 */
export function topoWaves(
  nodes: ReadonlyArray<GraphNode>,
): { ok: true; waves: number[][] } | { ok: false; cycles: number[][] } {
  const cycles = detectCycles(nodes);
  if (cycles.length > 0) return { ok: false, cycles };

  const known = new Set<number>(nodes.map((node) => node.n));

  // In-graph dependencies per task number; a duplicated number keeps its first entry.
  const deps = new Map<number, number[]>();
  for (const node of nodes) {
    if (!deps.has(node.n)) {
      deps.set(node.n, node.deps.filter((dep) => known.has(dep)));
    }
  }

  const placed = new Set<number>();
  let remaining = [...deps.keys()].sort((a, b) => a - b);
  const waves: number[][] = [];

  while (remaining.length > 0) {
    // The graph is acyclic, so every pass places at least one node.
    const wave = remaining.filter((n) => (deps.get(n) ?? []).every((dep) => placed.has(dep)));
    for (const n of wave) placed.add(n);
    waves.push(wave);
    remaining = remaining.filter((n) => !placed.has(n));
  }

  return { ok: true, waves };
}
