// Settings shared by every package's vitest.config.ts.
export const sharedTest = {
  include: ['test/**/*.test.ts', 'test/**/*.test.tsx'] as string[],
  environment: 'node' as 'node' | 'jsdom',
  passWithNoTests: true,
  testTimeout: 20000,
  restoreMocks: true,
};
