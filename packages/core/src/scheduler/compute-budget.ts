export function computeBudget(taskCount: number, base = 10, perTask = 3): number {
  return base + perTask * taskCount;
}
