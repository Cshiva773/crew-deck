# memory/ — the team memory store (Layer 3)

Git-versioned, per-repo memory that turns **rediscovery into recall** (see `PLAN.md` §10).

- **One lesson per file.** Start with a one-line summary.
- **Record** conventions, where things live, past fixes, and gotchas — plus *why* they mattered.
- **Agents read this first** (cheap recall) and **write learnings back on land** (the GitAgent write-back loop).
- **Keep it lean.** A bloated memory file becomes a per-turn token cost — prune aggressively.
- **Never store secrets.**
- Entries are diffable and commit-tied, so staleness is visible and correctable.

> Bonus: what an agent writes here on land (e.g. "renamed `getUser`→`getAccount`, callers in checkout/billing") doubles as the semantic record the Blockers attributor uses to say "A broke B."
