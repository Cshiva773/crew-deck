import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { nanoid } from "nanoid";
import { config } from "./config.js";

/**
 * Worktree pool — the "treehouse" model (PLAN.md FR-2, D-8).
 * A reusable pool of git worktrees, one per running task, kept warm
 * (deps/build cache intact) and returned on land rather than destroyed.
 *
 * SKELETON: acquire/release manage a pool record; the real git plumbing
 * (`git worktree add/remove`, detached HEAD, dirty detection) is wired via
 * simple-git in a later slice. Marked TODO below.
 */

export interface Worktree {
  id: string;
  repo: string;
  path: string;
  branch: string;
  state: "leased" | "in_use" | "free";
}

const pool = new Map<string, Worktree>();

mkdirSync(config.worktreeRoot, { recursive: true });

/** Acquire a clean worktree for a task on the given repo. */
export async function acquireWorktree(repo: string, taskId: string): Promise<Worktree> {
  // TODO: reuse a free warm worktree for this repo if available, else create one:
  //   git -C <repo> worktree add --detach <path>
  const id = nanoid(8);
  const branch = `crew-deck/${taskId}`;
  const wt: Worktree = { id, repo, path: join(config.worktreeRoot, id), state: "in_use", branch };
  pool.set(id, wt);
  return wt;
}

/** Return a worktree to the pool after a task lands (cleanup) — FR-7. */
export async function releaseWorktree(id: string): Promise<void> {
  const wt = pool.get(id);
  if (!wt) return;
  // TODO: git worktree: reset --hard, clean, delete branch; keep the dir warm in the pool.
  wt.state = "free";
}

/** Remove stale/idle worktrees. */
export async function pruneWorktrees(): Promise<void> {
  // TODO: prune only stale, clean, merged worktrees (safe pruning).
}
