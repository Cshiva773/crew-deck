# Crew Deck — Project Plan & Decision Record

> **The Integration & Blockers Brain for parallel AI coding.**
> A team dashboard where you dispatch parallel Claude-Code tasks — each isolated in a git worktree, gated by a `no-mistakes` pipeline, landed through a rebase-and-re-gate merge queue — with a live **Blockers board** that names *which* agent's work is stalling *which* task. One glance replaces six context-switches.

- **Status:** planning locked → execution started (scaffold)
- **Owner:** Shivansh
- **Repo:** https://github.com/Cshiva773/crew-deck
- **This document** is the living source of truth for goals, requirements, tech stack, and decisions. Use the numbered requirements (§5) and the decision log (§12) to review functionality later.

---

## 0. How to use this document

- **Reviewing functionality?** Check it against the numbered **Functional Requirements (FR-x)** and **Non-Functional Requirements (NFR-x)** in §5.
- **Questioning a choice?** Every locked choice is in the **Decision Log (§12)** with its rationale and the alternatives we rejected.
- **Building the next thing?** See **Build Slices (§14)** — Slice 1 is the spine.
- Keep this file updated as decisions change. It is the contract; the code implements it.

---

## 1. Summary

Running many AI coding agents in parallel is now easy; *keeping track of them* is not. Crew Deck is a local, team-shareable web dashboard that dispatches parallel Claude-Code agents, isolates each in its own worktree, forces every change through a quality gate before it can land, serializes landings through a rebase-and-re-gate merge queue, and surfaces every blocker — with the culprit named — on one board. The signature capability nobody else has: **causal blocker attribution** ("Task A's commit a3f2 broke Task B, and blocks C").

---

## 2. Problem & motivation

1. **Context-switching kills flow.** To learn the status of N parallel agents you must *enter* N terminals/sessions. State is scattered; you go to it.
2. **Amnesia × parallelism.** Each agent re-reads the repo cold. One measured team wasted ~22% of a week's tool-result tokens just re-establishing context they'd already learned.
3. **Conflicts are unattributed.** When one agent's landed work breaks another agent's task, existing tools show a symptom ("tests fail"), not the cause ("Task A renamed `getUser`").
4. **Token cost is invisible until the bill.** Parallel agents burn tokens fast with no live budget view.

The market (Vibe Kanban, Conductor, Nimbalyst, Composio AO, Superset) has made "board + parallel agents + worktrees" table stakes, but stops at "open a PR." Quality gating, semantic-conflict detection, and cross-agent blame are the whitespace.

---

## 3. Goals & non-goals

### Goals
- **G1** — Let one person (or a team) run many AI coding tasks in parallel **without the coordination tax** — specifically without context-switching to track them.
- **G2** — **`main` is never broken.** Nothing lands that fails the gate, and semantic conflicts are caught before landing.
- **G3** — When something is blocked, the board shows **what, why, and whose work caused it** — with one-click resolution.
- **G4** — **Token spend stays in a visible, enforceable range.**
- **G5** — Team-usable: a shared board a teammate can open, not a single-user CLI.

### Non-goals (for now)
- Not a general project-management tool (no sprints/roadmaps).
- Not a hosted SaaS in v1 — **local-first** dashboard.
- Not solving **cross-repo semantic** conflicts in v1 (git can't see across repos — see §15).
- Not replacing CI/CD — the gate is a *pre-land* local pipeline, complementary to CI.

---

## 4. Personas & usage

- **Primary — the developer (Shivansh):** dispatches 2–8 tasks, walks away, glances at the board, resolves the occasional blocker with one click.
- **Secondary — a teammate:** opens the same board over LAN to see status/blockers; shared, not siloed.

---

## 5. Requirements

> These are the checklist to review functionality against. Each is testable.

### 5.1 Functional requirements

| ID | Requirement |
|----|-------------|
| **FR-1** | **Dispatch** — create a task from a ticket/prompt; it appears on the board immediately. |
| **FR-2** | **Isolation** — each task gets a clean git worktree from a reusable pool (treehouse model); no two tasks share a working tree. |
| **FR-3** | **Agent execution** — each task runs an autonomous Claude-Code agent (Claude Agent SDK) in its worktree to make the change. |
| **FR-4** | **Quality gate** — before a task can land it must pass, in order: (1) lint/format, (2) typecheck/build, (3) tests, (4) LLM review. Stages 1–3 are deterministic (0 tokens) and run first; stage 4 runs only if 1–3 pass. |
| **FR-5** | **Merge queue** — landings are serialized. Each task rebases onto latest `main` and **re-runs the gate on the rebased branch** before landing (catches textual *and* semantic conflicts). |
| **FR-6** | **Blockers board with causal attribution** — any gate/queue failure renders as a blocker card naming the **culprit task + commit**, the **symptom**, and the **blast radius** (which other tasks it delays), with actions: hand back to agent / resolve myself / re-gate. |
| **FR-7** | **Cleanup** — on land: return the worktree to the pool (kept warm), delete the merged branch, tear down the agent session, close the task card, recompute affected blockers, and record the run (tokens/timings/outcome). |
| **FR-8** | **Token meter & budget** — live per-task and team-aggregate token spend on the board; a per-task hard budget; warn / auto-pause dispatch near the cap. |
| **FR-9** | **Memory store** — a git-versioned `memory/` of conventions, where-things-live, past fixes; agents read it first (recall) and write learnings back on land (GitAgent convention). |
| **FR-10** | **Multi-repo** — tasks are tagged by repo; cache and memory are namespaced per repo; a task may target one repo (or, later, linked tasks across repos). |
| **FR-11** | **Live board** — the board updates in real time via SSE; the user glances, never polls or dives in. |
| **FR-12** | **Overlap warning (soft)** — at dispatch, predict likely-touched files and flag two queued tasks that will probably collide; the user chooses parallel-anyway or serialize. Soft signal, never a hard lock. |
| **FR-13** | **Semantic-conflict detection** — the re-gate step (FR-5) surfaces logic breaks that produce no git conflict (e.g. renamed function, changed contract) as first-class blockers. |
| **FR-14** | **Agent definition as files** — each agent's identity/guardrails/skills are versioned files (`SOUL.md`, `RULES.md`, `skills/`); e.g. a `RULES.md` rule "never land until the gate passes." |

### 5.2 Non-functional requirements

| ID | Requirement |
|----|-------------|
| **NFR-1** | **`main` never breaks** — enforced by FR-4 + FR-5 (rebase-then-re-gate). |
| **NFR-2** | **Local-first** — runs on the developer's machine; no external service required to operate. |
| **NFR-3** | **Team-shareable** — the board is reachable by a teammate over LAN. |
| **NFR-4** | **Token spend bounded & visible** — see FR-8; deterministic checks first, prompt caching, per-task budget, blocker-loop cap. |
| **NFR-5** | **Security** — never store secrets in memory/board/prompts; treat any shared dev+prod store as read-only. |
| **NFR-6** | **Attribution correctness** — never name the wrong culprit; attribution is evidence-based (which commit's diff touched the now-failing symbol), not a guess. |
| **NFR-7** | **Scale target** — smooth at 4–8 concurrent tasks per developer (the observed real ceiling; above that, review is the bottleneck, not the model). |
| **NFR-8** | **Observability** — every run records token spend, timings, gate stage outcomes, and blocker causes. |

---

## 6. Architecture

Three layers. We **build our own** in Node/TS, informed by Vibe Kanban's design — we do not fork its Rust codebase (see D-1, D-2).

```
┌──────────────────────────────────────────────────────────┐
│  COCKPIT  (our build)                                     │
│   • Live task board (SSE)                                 │
│   • Blockers board — causal attribution + blast radius    │
│   • Token meter / budget bar                              │
├──────────────────────────────────────────────────────────┤
│  INTEGRATION BRAIN  (our build)                           │
│   • no-mistakes Gate (lint→typecheck→test→LLM review)     │
│   • Merge Queue (rebase + re-gate)                        │
│   • Blocker Attributor (who broke whom)                   │
│   • Memory store manager (versioned memory/ files)        │
├──────────────────────────────────────────────────────────┤
│  ORCHESTRATION SHELL  (our build, ideas from Vibe Kanban) │
│   • Task dispatch                                         │
│   • Claude-Code agents (Claude Agent SDK)                 │
│   • Worktree pool (treehouse model)                       │
└──────────────────────────────────────────────────────────┘
```

- **Cockpit** ← React + Vite + Tailwind/DaisyUI, live via SSE.
- **Brain** ← Node/Fastify services; a daemon watches task/worktree/gate state and emits blockers.
- **Shell** ← Node child processes + `git worktree` + Claude Agent SDK.

---

## 7. Task lifecycle (workflow)

```
Create → Acquire worktree → Agent codes → Gate ──fail──▶ Blocked (needs fix) ──▶ Agent
                                            │pass
                                            ▼
                                     Merge queue → Rebase onto latest main → Re-gate
                                            │pass                    │conflict/logic break
                                            ▼                        ▼
                                       Land on main            Blocker (culprit attributed)
                                            │                    │hand back / human resolve
                                            ▼                    └──▶ back to Agent / Rebase
                                        Cleanup
```

**Gate stages (FR-4):**
| Stage | Checks | Runs on | Token cost |
|-------|--------|---------|-----------|
| 1 · Lint/format | style; auto-fixes mechanical issues | linter | 0 |
| 2 · Typecheck/build | compiles, types resolve | compiler | 0 |
| 3 · Tests | existing + changed-branch tests pass | test runner | 0 |
| 4 · LLM review | logic/correctness read of the diff | Claude (only if 1–3 pass) | ~20–60k |

**Task states:** `queued → running → gating → queued-to-land → landing → landed`, with `blocked` reachable from `gating`/`landing`.

---

## 8. Key features / differentiators

- **Blockers board (FR-6)** — the anti-context-switch surface. State comes to you.
- **Causal attribution (NFR-6)** — names culprit task + commit + blast radius, not just a symptom. *This is what nobody else does.*
- **Semantic-conflict detection (FR-13)** — rebase-then-re-gate catches logic breaks that leave no git conflict.
- **Memory ⇄ Blockers reinforcement** — on land, cleanup writes what changed (e.g. "renamed `getUser`→`getAccount`, callers in checkout/billing"); that one record is *both* recall for the next agent *and* the semantic diff the attributor needs. Competitors' bolt-on memory can't do this because their memory doesn't know about the merge flow.

---

## 9. Token budget & cost control

> Runtime/operational cost — build-effort cost intentionally excluded.

**Rough per-task token shape** (agent coding dominates):

| Step | Driver | Rough tokens | Note |
|------|--------|-------------|------|
| Dispatch / scout | read ticket, predict files | 10–40k | small |
| **Agent codes** | reads/writes/iterates | **100–600k+** | dominant |
| Gate checks 1–3 | lint/typecheck/test | 0 | free |
| Gate LLM review | correctness read of diff | 20–60k | moderate |
| Merge-queue rebase | git op | 0 | free |
| Re-gate | re-review delta + tests | 10–40k | small |
| Blocker auto-resolve (if fires) | hand back to agent | 50–200k | the risk |
| Cleanup | teardown | 0 | free |
| **Typical total** | no blocker | **~150–350k** | ≈ $0.30–0.90 with caching; ≈ $2–3 without |

*$ uses Opus 4.8 ($5/1M in, $25/1M out), ~80/20 in/out, repo context prompt-cached (reads ≈ 0.1×). Order-of-magnitude, not a quote.*

**Control levers (NFR-4):**
1. **Deterministic checks first** — lint/typecheck/tests (0 tokens) before any LLM review; broken code never reaches a paid pass.
2. **Prompt caching** — cache repo/context across turns + re-gates → reads ≈ 0.1× (biggest lever).
3. **Per-task token budget** — hard ceiling (`CREW_DECK_TASK_TOKEN_BUDGET`); agent paces itself, escalates instead of running away.
4. **Model tiering** — Opus for coding; Haiku for scout/changelog/review-triage.
5. **Incremental re-gate** — on rebase, re-review only the delta.
6. **Blocker-loop cap** — auto-resolve retries capped (`CREW_DECK_BLOCKER_MAX_RETRIES`) before forcing a human.
7. **Board token meter** — per-task + team budget bar; warn / auto-pause near the cap.

---

## 10. Repo context & shared memory

**The cost:** amnesia × parallelism (~22% of a week's tokens wasted re-learning context).

**Three layers + the reinforcement:**
- **Layer 1 — Shared context cache (per repo).** Agents on the same repo share one warm cache (reads ≈ 0.1×); different repos each keep their own — degrades gracefully.
- **Layer 2 — Codebase index (retrieval).** Agents pull only the files a task needs, not the whole tree.
- **Layer 3 — Team memory store.** Living, versioned `memory/` files (conventions, fixes, gotchas); recall instead of re-derive.
- **Reinforcement** — memory writes double as the attributor's semantic record (see §8).

**Multi-repo (FR-10):** everything namespaced per repo; `memory/` lives *in* each repo so it travels with it (no wrong-repo recall); board tags cards by repo. One task across two repos = linked tasks or a multi-mount worktree. **Cross-repo semantic breaks are out of v1** (git can't see across repos; needs contract testing — §15).

**GitAgent convention (borrowed, not the runtime):** structure agent definition + memory as repo files — `SOUL.md`, `RULES.md`, `skills/`, `memory/` with write-back. We keep Claude Code as the runtime. *How it cuts tokens:* turns "re-explore the repo every task" (~30–80k) into "read a small `memory/` file" (~1–5k), with a stable cacheable `RULES.md`/`SOUL.md` prefix. *Caveat:* only a saving if `memory/` stays lean and pruned.

---

## 11. Tech stack (detailed)

| Layer | Choice | Version target | Why |
|-------|--------|----------------|-----|
| Language | **TypeScript** (strict) | ^5.6 | one language across server/web/shared |
| Monorepo | **pnpm workspaces** | pnpm 10.11 | `apps/server`, `apps/web`, `packages/shared` |
| Runtime | **Node** | 20 LTS | matches your stack + Claude Agent SDK |
| Server | **Fastify** | ^5 | fast, TS-first HTTP + SSE |
| Realtime | **Server-Sent Events** | native | server→client board push |
| Agent engine | **@anthropic-ai/claude-agent-sdk** | latest | Claude Code as a library; drives Opus 4.8 |
| Coding model | **Claude Opus 4.8** (`claude-opus-4-8`) | — | agent coding |
| Cheap model | **Claude Haiku 4.5** (`claude-haiku-4-5`) | — | scout/triage |
| Git / isolation | **`git worktree`** + `simple-git` | git 2.34+ | treehouse-style pool |
| DB | **SQLite** via `better-sqlite3` | ^11 | local, zero-config; good for board/blocker/token queries |
| Frontend | **React + Vite** | React 18 / Vite 5 | fast dev, matches artifact |
| UI | **Tailwind + DaisyUI** | tw 3 / daisy 4–5 | matches the plan artifact's look |
| Server state | **TanStack Query** | ^5 | fetch + live board state |
| Gate tools | **ESLint + `tsc` + Vitest** (shelled) + Claude review | — | the no-mistakes pipeline |
| Lint/format | **ESLint + Prettier** | — | also dogfoods our own gate |

**Repo layout:**
```
crew-deck/
├─ PLAN.md                 ← this document
├─ RULES.md                ← agent guardrails (GitAgent convention)
├─ memory/                 ← versioned team memory (Layer 3)
├─ package.json            ← pnpm workspace root
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ .env.example
├─ apps/
│  ├─ server/              ← Fastify API + SSE, gate, merge queue, attributor, agent driver, worktree pool
│  │  └─ src/{index,db,worktree,gate,agent}.ts, routes/
│  └─ web/                 ← React + Vite + Tailwind/DaisyUI board
│     └─ src/{main,App}.tsx
└─ packages/
   └─ shared/              ← shared TS types (Task, Blocker, Run, Stage, TokenUsage)
```

---

## 12. Decision log (why we chose what)

| # | Decision | Rationale | Rejected alternative |
|---|----------|-----------|----------------------|
| **D-1** | **Adopt-and-own the shell** (take Vibe Kanban's ideas/design, build our own) | Full control over the gate/merge/blocker flow; a head-start without a maintained fork | Plug-in (too little control); from-scratch with no reference (needlessly slow) |
| **D-2** | **Build in Node/TS, not Rust** | Our agent engine (Claude Agent SDK) is Node-native and the team is Node; a Rust base would be unmaintainable for us | Forking Vibe Kanban's Rust backend |
| **D-3** | **Local web dashboard** (not TUI, not IDE extension) | Anti-context-switch = a visual board you glance at; team-shareable over LAN | TUI (not visual/shareable); VS Code extension (heavy, single-user) |
| **D-4** | **Claude-Code agents via Claude Agent SDK** | Batteries-included coding agent (Read/Write/Edit/Bash) per worktree | Plain scripts (no autonomy); raw Messages API loop (reinvent the harness) |
| **D-5** | **SSE for the board** | Board is server→client push; SSE is simpler than WebSocket for one-directional live state | WebSocket (bidirectional overkill); polling (defeats "state comes to you") |
| **D-6** | **SQLite (better-sqlite3)** | Local, zero-config, synchronous, great for board/blocker/token queries | JSON files (poor querying); Postgres (needs a server, not local-first) |
| **D-7** | **Fastify** | Fast, TS-first, first-class SSE/stream support | Express (fine, but Fastify is more modern/typed) |
| **D-8** | **Optimistic isolation + serialized merge queue (rebase-then-re-gate)** | Max parallelism during work; safety at landing; catches semantic conflicts | Pessimistic file-locking (fragile — agents discover files dynamically) |
| **D-9** | **Deterministic gate checks before LLM review** | Fail fast, fail cheap (0 tokens) before spending on a paid review | LLM review first (wastes tokens on code that doesn't compile) |
| **D-10** | **Memory & agent definition as versioned files** (GitAgent convention) | Diffable, commit-tied, reviewable; fixes the "AGENTS.md drifts" problem; memory travels with the repo | External memory DB (bolted on, not merge-flow aware); GitClaw runtime (second runtime next to Claude Code) |
| **D-11** | **Per-repo cache & memory namespacing** | Correctness across multi-repo work; no wrong-repo recall | One global cache (breaks across repos) |
| **D-12** | **Soft overlap warning, not hard file locks** | Agents discover files as they work; a hard lock on a bad guess stalls the board | Pre-declared file locks |

---

## 13. Data model (high level)

- **task** — id, repo, title, prompt, state, worktree_id, branch, model, created_at, landed_at.
- **run** — id, task_id, stage, tokens_in, tokens_out, cost, started_at, ended_at, outcome.
- **blocker** — id, task_id (blocked), type (`merge_conflict`|`logic_break`|`dependency_wait`|`human_decision`|`environmental`), cause_task_id, cause_commit, symptom, blast_radius (task ids), state, created_at.
- **memory** — path, content, commit_sha, updated_at (mirrors versioned `memory/` files).
- **worktree** — id, repo, path, state (`free`|`leased`|`in_use`|`dirty`), warm (deps/cache present).

---

## 14. Build slices

**Slice 1 — the spine (ship first; already kills context-switching):**
1. **Adopt/stand up the shell** — board dispatches a task → gets a worktree → Claude agent runs → status shows on the board.
2. **Gate as a landing blocker** — a task can't move to done until lint→typecheck→test→review pass; failures render on the board.
3. **Merge queue: rebase-then-re-gate** — serialize landings; rebase onto latest `main` and re-gate; `main` never breaks.
4. **Blockers board — causal attribution** — render failures as blocker cards naming culprit task+commit and blast radius, with one-click resolution.

**Later slices:** token meter + budget enforcement (FR-8) · memory store + write-back (FR-9) · codebase index (Layer 2) · multi-repo linked tasks (FR-10) · overlap warning (FR-12) · agent-definition files (FR-14).

---

## 15. Risks & open items

| Risk | Mitigation / status |
|------|---------------------|
| **Attribution accuracy** — naming the wrong culprit is worse than none | Evidence-based only (commit diff touched the now-failing symbol), not a guess (NFR-6) |
| **Adopting a "sunsetting" base** — Vibe Kanban is community-maintained; we inherit any bugs | We build our own in Node/TS (D-2); we borrow ideas, not the codebase — so no upstream to track |
| **Merge-queue throughput** — serialized landing is sequential | Fine at 4–8 tasks/dev (NFR-7); revisit only if we push higher |
| **Memory bloat** — a fat `memory/` becomes a per-turn token cost | Keep lean, prune, version; recall must stay cheaper than rediscovery |
| **Cross-repo semantic breaks** — git can't see across repos | **Out of v1**; needs contract/integration testing between repos |

---

## 16. Glossary

- **Worktree pool (treehouse)** — reusable, kept-warm git worktrees so parallel tasks never share a working tree.
- **Gate** — the pre-land pipeline: lint → typecheck → test → LLM review.
- **Merge queue** — serialized landing; each task rebases onto latest `main` and re-gates before landing.
- **Re-gate** — running the gate again on the rebased branch (catches semantic conflicts).
- **Blocker** — a stuck task with a typed cause; the board attributes it to the culprit task/commit.
- **Blast radius** — the set of other tasks a blocker is delaying.
- **Attributor** — the daemon that computes "A broke B" from commits + failing symbols.

---

## 17. Sources

- Landscape: Nimbalyst (parallel-agent & worktree tool roundups), Vibe Kanban (GitHub, BloopAI), Composio agent-orchestrator (GitHub), Conductor, awesome-agent-orchestrators, Claude Code worktrees docs.
- Repo-context/memory: Augment (cross-agent organizational memory; AGENTS.md), Supermemory (large-repo memory bottleneck), Cognee (persistent codebase memory).
- GitAgent: lyzr.ai/blog/gitagent, open-gitagent.
- Original inspirations: `kunchenguid/treehouse`, `kunchenguid/firstmate`, `kunchenguid/no-mistakes`.
