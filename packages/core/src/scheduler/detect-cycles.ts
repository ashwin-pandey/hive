import type { GraphNode } from '../types';

/**
 * Every dependency cycle of the task graph, found with Tarjan's strongly connected components.
 * A cycle is a component with more than one node, or a single node that lists itself in its deps.
 * Pure: never mutates `nodes`. Unknown dependencies are ignored. Each cycle is sorted ascending,
 * and the list is sorted by the first element of each cycle.
 */
export function detectCycles(nodes: ReadonlyArray<GraphNode>): number[][] {
  const count = nodes.length;

  // Position of each task number in `nodes`; dependencies on unknown numbers are dropped.
  const position = new Map<number, number>();
  nodes.forEach((node, i) => {
    if (!position.has(node.n)) position.set(node.n, i);
  });

  const succ: number[][] = nodes.map((node) => {
    const out: number[] = [];
    for (const dep of node.deps) {
      const target = position.get(dep);
      if (target !== undefined) out.push(target);
    }
    return out;
  });

  const indexOf = new Array<number>(count).fill(-1);
  const low = new Array<number>(count).fill(0);
  const onStack = new Array<boolean>(count).fill(false);
  const stack: number[] = [];
  const cycles: number[][] = [];
  let counter = 0;

  const connect = (v: number): void => {
    indexOf[v] = counter;
    low[v] = counter;
    counter += 1;
    stack.push(v);
    onStack[v] = true;

    for (const w of succ[v]) {
      if (indexOf[w] === -1) {
        connect(w);
        low[v] = Math.min(low[v], low[w]);
      } else if (onStack[w]) {
        low[v] = Math.min(low[v], indexOf[w]);
      }
    }

    if (low[v] === indexOf[v]) {
      const component: number[] = [];
      let w: number;
      do {
        w = stack.pop() as number;
        onStack[w] = false;
        component.push(nodes[w].n);
      } while (w !== v);

      const selfLoop = succ[v].includes(v);
      if (component.length > 1 || selfLoop) {
        cycles.push(component.sort((a, b) => a - b));
      }
    }
  };

  for (let v = 0; v < count; v += 1) {
    if (indexOf[v] === -1) connect(v);
  }

  return cycles.sort((a, b) => a[0] - b[0]);
}
