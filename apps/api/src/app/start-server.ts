import type { ApiDeps } from '../api-deps';
import { purgeIdempotency } from './purge-idempotency';

export interface ListenableApp {
  listen(opts: { port: number; host: string }): Promise<unknown>;
  close(): Promise<unknown>;
  server: { address(): { port: number } | string | null };
}
export interface StartServerArgs {
  app: ListenableApp;
  deps: Pick<ApiDeps, 'config' | 'token' | 'tokenRequired' | 'engine' | 'intervals' | 'db' | 'clock'>;
  print(line: string): void;
}

export async function startServer(a: StartServerArgs): Promise<{ port: number; stop(): Promise<void> }> {
  await a.deps.engine.start();
  await a.app.listen({ port: a.deps.config.server.port, host: a.deps.config.server.bind });
  const address = a.app.server.address();
  const port = typeof address === 'object' && address !== null ? address.port : a.deps.config.server.port;
  const purge = a.deps.intervals.setInterval(() => {
    purgeIdempotency(a.deps);
  }, 3600000);
  a.print(
    a.deps.tokenRequired === false
      ? `Orchestrator ready: http://127.0.0.1:${port}/`
      : `Orchestrator ready: http://127.0.0.1:${port}/?t=${a.deps.token}`,
  );
  return {
    port,
    async stop(): Promise<void> {
      purge.clear();
      await a.app.close();
      await a.deps.engine.stop();
    },
  };
}
