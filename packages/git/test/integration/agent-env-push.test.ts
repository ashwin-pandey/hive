import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { buildAgentEnv } from '@orch/core/build-agent-env';
import { buildOrchEnv } from '@orch/core/build-orch-env';
import { createNodeExec } from '../../src/exec/node-exec';
import { makeRealGit, type RealGit } from '../helpers/real-git';

let h: RealGit;
let srv: Server;
let seen: Array<Record<string, string | string[] | undefined>>;
let url: string;
beforeEach(async () => {
  h = await makeRealGit();
  await h.prepare();
  seen = [];
  srv = createServer((req, res) => { seen.push(req.headers); res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="test"' }); res.end('no'); });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/o/n.git`;
  await h.git(['--git-dir', h.mirror, 'remote', 'set-url', 'origin', url]);
});
afterEach(async () => { srv.closeAllConnections(); await new Promise<void>((r) => srv.close(() => r())); h.cleanup(); });

const processEnv = (): Record<string, string> => ({ PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: join(h.base, 'userhome'), GH_TOKEN: 'tok', SSH_AUTH_SOCK: '/s' });
const run = (argv: string[], env: Record<string, string>) => createNodeExec().run(argv, { cwd: h.mergeWorktree, env, timeoutMs: 30000 });

describe('agent environment cannot push (git-spec 10 item 33)', () => {
  it('git push origin HEAD with buildAgentEnv fails without prompting and the server never sees an Authorization header', async () => {
    const env = buildAgentEnv({ processEnv: processEnv(), execDir: join(process.execPath, '..'), extraPath: [] });
    expect(env.GH_TOKEN).toBeUndefined();
    expect(env.SSH_AUTH_SOCK).toBeUndefined();
    const r = await run(['git', 'push', 'origin', 'HEAD'], env);
    expect(r.exitCode).not.toBe(0);
    expect(r.stderr).toMatch(/terminal prompts disabled|could not read Username/i);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((hd) => hd.authorization === undefined)).toBe(true);
  });

  it('the orchestrator push argv with a credential helper does send an Authorization header', async () => {
    const env = buildOrchEnv({ processEnv: processEnv() });
    expect(env.GH_TOKEN).toBe('tok');
    const helper = '!f() { echo username=u; echo password=p; }; f';
    const r = await run(['git', '-c', 'credential.helper=', '-c', `credential.helper=${helper}`, 'push', '--no-verify', 'origin', `refs/heads/orch/r-4kx9m2/run:refs/heads/orch/r-4kx9m2/run`], env);
    expect(r.exitCode).not.toBe(0);
    expect(seen.some((hd) => typeof hd.authorization === 'string' && hd.authorization.startsWith('Basic '))).toBe(true);
  });
});
