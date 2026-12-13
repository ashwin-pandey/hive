import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Config } from '@orch/core/ports';
import { createNodePorts } from '@orch/engine/node-ports/create-node-ports';
import { createServices, type Services } from '../../src/main/create-services';

export interface RealServices {
  services: Services; home: string; port: number; token: string; lines: string[];
  /** Fetch against the real socket with the token header. */
  get(path: string, headers?: Record<string, string>): Promise<Response>;
  close(): Promise<void>;
}

/** A complete service graph (real SQLite file, real node ports, fake adapter available) listening on an OS-chosen port of 127.0.0.1. */
export async function makeRealServices(over: { config?: (c: Config) => Config; webRoot?: string | null } = {}): Promise<RealServices> {
  const root = resolve(process.cwd(), '../..');
  const home = mkdtempSync(join(tmpdir(), 'orch-api-it-'));
  const defaults = JSON.parse(readFileSync(join(root, 'packages/core/src/config.defaults.json'), 'utf8')) as Config;
  let config: Config = { ...defaults, home, server: { port: 0, bind: '127.0.0.1' } };
  if (over.config) config = over.config(config);
  const lines: string[] = [];
  const ports = createNodePorts();
  const log = { debug: () => undefined, info: (m: string) => { lines.push(m); }, warn: (m: string) => { lines.push(m); }, error: (m: string) => { lines.push(m); } };
  const services = await createServices({
    config, ...ports, log, sleep: async () => undefined,
    processEnv: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home }, execDir: join(process.execPath, '..'),
    claudeBin: '/nonexistent/claude', scenariosDir: join(root, 'packages/adapters/fixtures/fake-scenarios'),
    promptsDir: join(root, 'packages/engine/prompts'), specPath: join(root, 'docs/foundation/prompt-spec.md'),
    webRoot: over.webRoot ?? null, openapiPath: join(root, 'packages/contract/openapi.json'), version: '0.0.0-test',
  });
  await services.app.listen({ port: 0, host: '127.0.0.1' });
  const port = (services.app.server.address() as AddressInfo).port;
  services.setPort(port);
  return {
    services, home, port, token: services.token, lines,
    get: (path, headers = {}) => fetch(`http://127.0.0.1:${port}${path}`, { headers: { 'X-Orch-Token': services.token, ...headers }, redirect: 'manual' }),
    close: async () => { await services.close(); rmSync(home, { recursive: true, force: true }); },
  };
}
