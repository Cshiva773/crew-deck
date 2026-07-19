# Crew Deck

**The Integration & Blockers Brain for parallel AI coding.** Dispatch parallel Claude-Code tasks — each isolated in a git worktree, gated by a `no-mistakes` pipeline, landed through a rebase-and-re-gate merge queue — with a live **Blockers board** that names *which* agent's work is stalling *which* task.

> 📄 Full goals, requirements, tech stack, and every decision: **[`PLAN.md`](./PLAN.md)** (PDF: `PLAN.pdf`).

## Stack

TypeScript · pnpm workspaces · **Node 20 + Fastify** (API + SSE) · **@anthropic-ai/claude-agent-sdk** (Opus 4.8) · `git worktree` + `simple-git` · **SQLite** (better-sqlite3) · **React + Vite + Tailwind/DaisyUI**. See `PLAN.md` §11.

## Layout

```
apps/server   Fastify API + SSE, gate, merge queue, attributor, agent driver, worktree pool
apps/web      React board (the cockpit)
packages/shared   shared TS types (the contract)
memory/       versioned team memory store (GitAgent convention)
RULES.md      agent guardrails
```

## Quickstart

```bash
# 1. install (pnpm workspaces)
pnpm install

# 2. configure
cp .env.example .env      # add ANTHROPIC_API_KEY (or run `claude` once for the CLI profile)

# 3. run both apps
pnpm dev                  # server on :4319, web on :5319
# or individually:
pnpm dev:server
pnpm dev:web
```

Open **http://localhost:5319**, dispatch a task, and watch it move across the board live (SSE).

## Status

Slice 1 skeleton — the **spine** is scaffolded (dispatch → worktree → agent → gate → merge queue → cleanup, with a live board). The heavy integrations (real `git worktree`, Claude Agent SDK wiring, real lint/test/review, rebase-and-re-gate, causal attributor) are marked `TODO` in the source and tracked against the requirements in `PLAN.md` §5 / build slices §14.
