import { runMain } from './run-main';

// node:url is not an allowed import here; a file: URL's pathname is the path on POSIX.
const repoRoot = decodeURIComponent(new URL('../../..', import.meta.url).pathname);

runMain({ env: process.env, repoRoot, print: (l) => { console.log(l); } }).then(
  (handle) => {
    let stopping = false;
    const shutdown = (): void => {
      if (stopping) return;
      stopping = true;
      setTimeout(() => process.exit(1), 30000).unref();
      handle.stop().then(
        () => process.exit(0),
        () => process.exit(1),
      );
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  },
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
