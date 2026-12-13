import type { GraphNode } from '../types';

/** Lists each dependency that is not the `n` of any node, sorted by n then dep. Pure; does not mutate input. */
export function unknownDeps(nodes: ReadonlyArray<GraphNode>): Array<{ n: number; dep: number }> {
  const known = new Set<number>(nodes.map((node) => node.n));
  const out: Array<{ n: number; dep: number }> = [];
  for (const node of nodes) {
    for (const dep of node.deps) {
      if (!known.has(dep)) out.push({ n: node.n, dep });
    }
  }
  return out.sort((a, b) => a.n - b.n || a.dep - b.dep);
}
