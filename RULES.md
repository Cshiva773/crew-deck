# Agent Rules (guardrails)

> GitAgent-style hard constraints every Crew Deck agent must obey. Loaded into each agent's context. These are boundaries, not suggestions.

## Landing
- **Never mark a task done or land it until the gate passes** (lint → typecheck → test → LLM review, in that order).
- **Never push to a remote or open a PR** unless the task's project mode explicitly allows it and the human authorized it.
- **`main` is sacred** — only the merge queue lands to `main`, after a rebase-then-re-gate.

## Isolation
- Work **only inside your assigned worktree**. Never touch another task's worktree or branch.
- Do not run repo-wide destructive git commands (`reset --hard` on shared branches, force-push, branch deletes outside your own).

## Data & secrets
- **Never store secrets** (keys, tokens, `.env` contents) in memory files, task cards, prompts, or commits.
- Treat any shared dev+prod data store as **read-only** unless a running service writes it itself.

## Memory
- Read `memory/` first (recall) before exploring the repo.
- On completion, write concise learnings back — one lesson per file, a one-line summary at top. Update an existing note rather than duplicating. Don't record what the repo/history already captures.

## Scope
- Do only what the task asks. Don't add features, refactors, or abstractions beyond the request.
- When blocked on a decision only the human can make, stop and surface it — don't guess on irreversible actions.
