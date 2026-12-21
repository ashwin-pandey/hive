// Settings shared by every package's vitest.config.ts.
export const sharedTest = {
  include: ['test/**/*.test.ts', 'test/**/*.test.tsx'] as string[],
  environment: 'node' as 'node' | 'jsdom',
  passWithNoTests: true,
  testTimeout: 20000,
  // Harness cleanup (stopping an engine, removing temp git repositories) can take longer than the 10 s default when many test files run at once.
  hookTimeout: 60000,
  restoreMocks: true,
};
