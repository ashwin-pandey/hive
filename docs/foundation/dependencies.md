# Dependencies (fixed set; builders never add one)

Package manager: pnpm workspaces, Node 26, ESM, TypeScript strict. Versions are not written here: the scaffold card (F-001) installs the latest stable of each name below, commits `pnpm-lock.yaml`, and every later card installs with `--frozen-lockfile --offline`. A builder that needs anything not listed writes `.orch/out/BLOCKED.md`. Allowed Node built-ins are listed per package; `node:` prefix always.

## Global dev dependencies (root `package.json`, available to every package, not imported by source except `vitest`)

| Name | Use |
| --- | --- |
| typescript | `tsc --noEmit` |
| vitest | tests (`import { describe, it, expect } from 'vitest'`) |
| eslint | lint |
| typescript-eslint | lint rules and parser |
| @types/node | Node typings |

Import-boundary lint uses ESLint core `no-restricted-imports`; no plugin is added.

## Allowed imports per package

Workspace packages are named `@orch/<folder>` (`@orch/contract`, `@orch/core`, ...). "Runtime" are `dependencies`; "dev" are `devDependencies` of that package.

| Package | Runtime | Dev | May import workspace packages | Node built-ins |
| --- | --- | --- | --- | --- |
| contract | zod | openapi-typescript | none | none (generated types only; the generator script runs at build) |
| core | picomatch, zod | @types/picomatch | contract | none. Never `fs`, `child_process`, `crypto`, `Date.now`, `Math.random` |
| store | better-sqlite3, zod | @types/better-sqlite3 | contract, core | `node:fs`, `node:path` |
| git | none | none | contract, core | `node:path`, `node:child_process` (only in `exec/` executors), `node:fs` (only in `exec/`) |
| exit | picomatch, zod | @types/picomatch | contract, core | `node:path`, `node:fs` |
| policy | zod | none | contract, core | `node:path` |
| memory | none | none | contract, core | `node:path` |
| usage | zod | none | contract, core | none |
| adapters | zod | none | contract, core, policy | `node:child_process`, `node:path`, `node:readline` |
| engine | none | none | contract, core, store, git, exit, policy, memory, usage, adapters | `node:fs`, `node:path`, `node:child_process`, `node:os`, `node:crypto` |
| apps/api (`@orch/api`) | fastify, @fastify/cookie, @fastify/static, zod | tsx (runs `src/main.ts` for the `start` script) | contract, core, store, engine | `node:crypto`, `node:path`, `node:fs`, `node:http` |
| apps/web (`@orch/web`) | react, react-dom | vite, @vitejs/plugin-react, @testing-library/react, @testing-library/user-event, jsdom, @types/react, @types/react-dom, openapi-typescript | contract (types only) | none (browser) |

Notes.
- `zod` validates every untrusted input: adapter output, `result.json`, `verdict.json`, request bodies, config.
- `picomatch` is the only glob library (always called with `{ dot: true }`).
- `better-sqlite3` is used only by `store`. Foundation validate scripts use `node:sqlite` and no dependency.
- `fastify` serves REST and SSE (SSE written on `reply.raw`; no SSE plugin). `@fastify/static` serves the built web app. `@fastify/cookie` reads and sets `orch_token`.
- The OpenAPI file is served as raw text; no YAML parser is a dependency.
- Web tests run in vitest with the `jsdom` environment. Browser calls use the platform `fetch` and `EventSource`; no HTTP client, router or state library.
- `foundation/validate-*.mjs` and `tools/*.mjs` use only Node built-ins.
- Import direction (lint-enforced): `contract <- core <- store, git, exit, policy, memory, usage, adapters <- engine <- api`. `web` imports types from `contract` only.
- Banned everywhere: `lodash`, `axios`, `dotenv`, `uuid`, `nanoid`, `date-fns`, `express`, any ORM, any logger library (use the injected logger interface), any test library besides the listed ones.
