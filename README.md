<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hive-logo-dark.svg">
    <img src="docs/assets/hive-logo.svg" alt="Hive logo" width="96">
  </picture>
</p>

<h1 align="center">Hive</h1>

<p align="center">
  A local orchestrator that plans, runs and reviews coding work across many Claude Code sessions, safely and within your usage limits.
</p>

<p align="center">
  <img alt="Status: in development" src="https://img.shields.io/badge/status-in%20development-orange">
  <img alt="License: PolyForm Noncommercial 1.0.0" src="https://img.shields.io/badge/license-PolyForm%20Noncommercial%201.0.0-blue">
  <img alt="Node 26" src="https://img.shields.io/badge/node-26-339933">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/typescript-strict-3178c6">
</p>

---

## What is Hive?

Large changes do not fit in one agent session. Hive takes a goal for an existing repository, asks a planner session to break it into a graph of small tasks, waits for your approval, and then runs those tasks in parallel in isolated git worktrees. A separate QA session checks every task against an explicit contract before anything is merged.

Hive runs on your machine and drives the `claude` CLI under your own accounts. There is no hosted backend and nothing leaves your computer except what Claude Code and `gh` already send.

> **Status:** Hive is under active development and has no release yet. The version 1 scope is described below and may change.

## How it works

1. **Plan.** A planner session reads the repository and proposes a task graph. Each task has a file scope and a contract of checks that define "done".
2. **Review and approve.** You read the plan, then approve it. Plans cannot be edited after approval; cancel or start a follow-up run instead.
3. **Build.** Tasks that have no unmet dependencies run in parallel, each in its own worktree and branch (`orch/<runId>/t<n>`), under a strict permission preset.
4. **Verify.** A QA session, on a different profile from the builder, checks the work. A task gets three attempts, then it needs you.
5. **Merge.** Passing tasks merge into the run branch (`orch/<runId>/run`). The final result is checked and pushed through `gh`.

## Features (version 1)

- **Task DAG with parallel execution** in isolated git worktrees.
- **Contract-based exit checks.** Each task finishes only when its declared checks pass, not when the agent says so.
- **Strict permissions.** One locked-down preset: scoped file edits, no network tools, no pushing from agents.
- **Usage awareness.** Reads the real five-hour and seven-day windows from Claude Code, parks an account at 90% of its five-hour window, and writes a checkpoint commit before a limit hits. A fresh session continues after the reset.
- **Independent QA.** The QA profile must differ from the builder profile.
- **Run memory.** An append-only `memory.md` per run keeps the most recent notes available to later tasks.
- **Local web console.** Runs list, run detail with a task table, plan review and approval, accounts and profiles, and a banner for tasks that need you.
- **Local-only API.** Served on `127.0.0.1`, protected by a per-process token, with an OpenAPI description.

Not in version 1: other providers (Codex, Gemini, local models), mid-run plan edits, tiered escalation, team features.

## Architecture

A TypeScript monorepo (pnpm workspaces, strict mode, ESM) with a one-way dependency order:

```
contract <- core <- store, git, exit, policy, memory, usage, adapters <- engine <- api
                                                                          web (imports contract types only)
```

| Package | Responsibility |
| --- | --- |
| `@orch/contract` | OpenAPI types, JSON schemas, error catalogue, event schema |
| `@orch/core` | Domain types, state machines, scheduler, shared ports |
| `@orch/store` | SQLite persistence and migrations |
| `@orch/git` | Mirror, worktrees, branches and merges |
| `@orch/exit` | Contract checks and outcome classification |
| `@orch/policy` | Permission presets and command rules |
| `@orch/memory` | Run notes |
| `@orch/usage` | Usage windows and limit handling |
| `@orch/adapters` | Claude Code adapter and a scripted fake adapter |
| `@orch/engine` | The run loop that ties everything together |
| `@orch/api` | Local HTTP API and server-sent events |
| `@orch/web` | The browser console |

## Requirements

- Node.js 26 and pnpm
- The [Claude Code](https://claude.com/claude-code) CLI, logged in
- Git and the GitHub CLI (`gh auth status` must pass)
- A repository with a runnable test command

## Getting started

Hive has no installable release yet. To work on it or try it locally:

```sh
git clone git@github.com:ashwin-pandey/hive.git
cd hive
pnpm install
```

Run the checks:

```sh
pnpm lint
pnpm typecheck
pnpm test
```

`pnpm test` runs every package. The API's console tests need the web console built first (see below). Two timing-sensitive tests can fail under heavy load and pass when run alone.

## Running locally

1. **Build the web console** (once, and again after changing `apps/web`):

   ```sh
   pnpm --filter @orch/web exec vite build
   ```

   The API serves `apps/web/dist` when it exists, and runs without the console otherwise.

2. **Start the service:**

   ```sh
   ORCH_CLAUDE_BIN="$(which claude)" pnpm --filter @orch/api start
   ```

3. **Open the launch URL** that the service prints:

   ```
   Orchestrator ready: http://127.0.0.1:8787/?t=<token>
   ```

   The URL sets a cookie and redirects to the console. The token is random and changes every time the service starts, so use the URL from the current run. Stop the service with Ctrl-C.

| Setting | Default | Notes |
| --- | --- | --- |
| `ORCH_PORT` | `8787` | An integer from 0 to 65535. Use `0` for any free port. |
| `ORCH_CLAUDE_BIN` | `/usr/local/bin/claude` | Path to the `claude` CLI. Set it if `claude` lives elsewhere. |
| `HOME` | your home directory | Hive keeps its database, logs and run files in `~/.orch`. Point `HOME` at another directory to keep trial runs separate. |

The service listens on `127.0.0.1` only.

### First run

1. Open the launch URL.
2. In the accounts and profiles screen, add an account (provider `claude_code`) and a profile.
3. Create a run: choose the repository, the goal and the repository's test command.
4. Review the plan the planner proposes, then approve it.

Hive has been tested with scripted fake agents and with real git. It has not yet been run end to end with live Claude Code sessions, so try it first on a small throwaway repository.

## Security model

- The service binds to `127.0.0.1` and checks the `Host` and `Origin` headers.
- Access needs a random per-process token, delivered through a launch URL and an `HttpOnly` cookie.
- Agent sessions run with an allow list of tools; pushing, committing, network fetches and deletions are denied. Hive itself performs git and `gh` operations.

## License

Hive is **source-available, not open source.** It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE).

- You may read, run, modify and share it for noncommercial purposes: personal use, research, education, and nonprofit work.
- You may **not** use it commercially, including inside a company, in a paid product or service, or for client work. Cloning or forking does not change this.
- The copyright holder, Ashwin Pandey, keeps all rights, including commercial use.

For a commercial license, contact [@ashwin-pandey](https://github.com/ashwin-pandey).

Copyright (c) 2026 Ashwin Pandey
