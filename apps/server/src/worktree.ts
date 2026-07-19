import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { nanoid } from "nanoid";
import { simpleGit } from "simple-git";
import { config } from "./config.js";

/**
 * Worktree pool — the "treehouse" model (PLAN.md FR-2, D-8).
 * Each running task gets its own clean git worktree off the target repo, so
 * parallel tasks never share a working tree. Real git plumbing via simple-git.
 *
 * v1: `repo` is a path to a local git repo. Remote-URL clone-on-demand and
 * warm pooling (keeping worktrees + deps cached across tasks) are later work.
 */

export interface Worktree {
  id: string;
  repo: string; // as given by the task (path or identifier)
  repoPath: string; // resolved absolute path to the git repo
  path: string; // the worktree working directory
  branch: string; // the task's branch
  state: "in_use" | "free";
}

const pool = new Map<string, Worktree>();

mkdirSync(config.worktreeRoot, { recursive: true });

/** Acquire a clean worktree for a task on the given repo (FR-2). */
export async function acquireWorktree(repo: string, taskId: string): Promise<Worktree> {
  const repoPath = resolve(repo);
  const git = simpleGit(repoPath);

  if (!(await git.checkIsRepo())) {
    throw new Error(`not a git repository: ${repoPath} (task ${taskId})`);
  }

  const id = nanoid(8);
  const wtPath = resolve(join(config.worktreeRoot, id));
  const branch = `crew-deck/${taskId}`;

  // Create a new branch off the repo's current HEAD in an isolated worktree.
  await git.raw(["worktree", "add", "-b", branch, wtPath, "HEAD"]);

  // Best-effort: give the fresh worktree the repo's installed deps so the gate
  // can run its lint/typecheck/test scripts without a full reinstall. (Warm
  // pooling that keeps deps per-worktree is later work; may fail on drvfs.)
  try {
    const parentModules = join(repoPath, "node_modules");
    const wtModules = join(wtPath, "node_modules");
    if (existsSync(parentModules) && !existsSync(wtModules)) {
      symlinkSync(parentModules, wtModules, "dir");
    }
  } catch {
    /* symlink unsupported here — gate scripts needing deps will fail loudly instead */
  }

  const wt: Worktree = { id, repo, repoPath, path: wtPath, branch, state: "in_use" };
  pool.set(id, wt);
  return wt;
}

/** Return a worktree after a task lands (cleanup) — FR-7. */
export async function releaseWorktree(id: string): Promise<void> {
  const wt = pool.get(id);
  if (!wt) return;
  const git = simpleGit(wt.repoPath);
  try {
    // TODO (later): warm reuse — reset --hard + clean and keep the dir + deps
    // in the pool instead of removing, so the next task on this repo starts fast.
    await git.raw(["worktree", "remove", wt.path, "--force"]);
    await git.deleteLocalBranch(wt.branch, true).catch(() => {
      /* branch may be gone if it was merged/renamed — ignore */
    });
  } catch {
    // leave a dangling worktree for prune() to reap rather than throwing during cleanup
  }
  pool.delete(id);
}

/** Remove stale worktree admin records. */
export async function pruneWorktrees(): Promise<void> {
  const repoPaths = new Set([...pool.values()].map((w) => w.repoPath));
  for (const rp of repoPaths) {
    await simpleGit(rp)
      .raw(["worktree", "prune"])
      .catch(() => {});
  }
}

/** Introspection for tests / the board. */
export function listWorktrees(): Worktree[] {
  return [...pool.values()];
}
