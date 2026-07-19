import { nanoid } from "nanoid";
import type { CreateTaskInput, Task, TaskState } from "@crew-deck/shared";
import { boardState, insertRun, insertTask, updateTask } from "./db.js";
import { bus } from "./bus.js";
import { config } from "./config.js";
import { acquireWorktree, releaseWorktree, type Worktree } from "./worktree.js";
import { runAgent } from "./agent.js";
import { runGate } from "./gate.js";

/**
 * Task pipeline orchestrator — PLAN.md §7.
 * dispatch → worktree → agent → gate → merge queue (rebase + re-gate) → cleanup.
 * Emits board snapshots at each transition (FR-11). Real git/agent/gate calls
 * live in worktree.ts / agent.ts / gate.ts (skeletons for now).
 */

function now() {
  return new Date().toISOString();
}

function setState(task: Task, state: TaskState): Task {
  const updated = updateTask(task.id, { state })!;
  bus.emitEvent({ type: "task", task: updated });
  bus.emitEvent({ type: "board", state: boardState() });
  return updated;
}

function log(taskId: string, message: string) {
  bus.emitEvent({ type: "log", taskId, message });
}

/** FR-1: create + dispatch a task, then run its pipeline in the background. */
export function dispatchTask(input: CreateTaskInput): Task {
  const task: Task = {
    id: nanoid(10),
    repo: input.repo,
    title: input.title,
    prompt: input.prompt,
    state: "queued",
    model: config.model,
    createdAt: now(),
    tokensIn: 0,
    tokensOut: 0,
  };
  insertTask(task);
  bus.emitEvent({ type: "board", state: boardState() });

  // Fire-and-forget the pipeline; errors are surfaced as logs.
  void runPipeline(task).catch((err) => {
    log(task.id, `pipeline error: ${String(err)}`);
    setState(task, "blocked");
  });

  return task;
}

async function runPipeline(task: Task): Promise<void> {
  // FR-2: isolation
  let current = setState(task, "running");
  const wt = await acquireWorktree(current.repo, current.id);
  current = updateTask(current.id, { worktreeId: wt.id, branch: wt.branch })!;

  // FR-3: agent codes
  log(current.id, "agent: coding…");
  const agent = await runAgent(current, wt);
  recordRun(current.id, "agent", agent.tokensIn, agent.tokensOut, agent.ok ? "done" : "error");
  if (!agent.ok) {
    setState(current, "blocked");
    return;
  }

  // FR-4: gate
  current = setState(current, "gating");
  const results = await runGate(current, wt);
  for (const r of results) recordRun(current.id, r.stage, r.tokensIn, r.tokensOut, r.passed ? "pass" : "fail");
  const failed = results.find((r) => !r.passed);
  if (failed) {
    log(current.id, `gate failed at ${failed.stage}: ${failed.detail}`);
    setState(current, "blocked");
    // TODO: create a Blocker (human_decision / environmental) via db.upsertBlocker.
    return;
  }

  // FR-5: merge queue (serialized) — rebase onto latest main + re-gate before landing.
  current = setState(current, "queued_to_land");
  await mergeQueue.enqueue(async () => {
    current = setState(current, "landing");
    await landOnMain(current, wt);
  });
}

/** FR-5: rebase-then-re-gate, then land. SKELETON — git plumbing is TODO. */
async function landOnMain(task: Task, wt: Worktree): Promise<void> {
  // TODO: git rebase onto latest main; if textual conflict → Blocker(merge_conflict).
  // TODO: re-run gate on rebased branch; if tests now fail → Blocker(logic_break) with
  //       cause attributed to whatever landed since (the Attributor). PLAN.md FR-6/FR-13.
  // TODO: git merge --ff-only into main.
  log(task.id, "landed on main (placeholder)");

  // FR-7: cleanup
  await releaseWorktree(wt.id);
  recordRun(task.id, "cleanup", 0, 0, "done");
  updateTask(task.id, { state: "landed", landedAt: now() });
  bus.emitEvent({ type: "board", state: boardState() });
  // TODO: write learnings to memory/ (§10 L3) — doubles as the attributor's semantic record.
}

// ---- serialized merge queue (FR-5) ----------------------------------------

class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.tail.then(job, job);
    this.tail = run.catch(() => {});
    return run;
  }
}
const mergeQueue = new SerialQueue();

// ---- helpers ---------------------------------------------------------------

function recordRun(
  taskId: string,
  stage: Parameters<typeof insertRun>[0]["stage"],
  tokensIn: number,
  tokensOut: number,
  outcome: "pass" | "fail" | "done" | "error",
) {
  insertRun({
    id: nanoid(10),
    taskId,
    stage,
    tokensIn,
    tokensOut,
    startedAt: now(),
    endedAt: now(),
    outcome,
  });
}
