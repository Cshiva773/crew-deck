import type { GateResult, GateStage, Task } from "@crew-deck/shared";
import type { Worktree } from "./worktree.js";

/**
 * The no-mistakes gate — FR-4 / PLAN.md §7, D-9.
 * Runs deterministic checks first (0 tokens), and the paid LLM review LAST,
 * only if lint/typecheck/test all pass. Short-circuits on the first failure.
 */

const STAGES: GateStage[] = ["lint", "typecheck", "test", "review"];

export async function runGate(task: Task, wt: Worktree): Promise<GateResult[]> {
  const results: GateResult[] = [];
  for (const stage of STAGES) {
    const res = await runStage(stage, task, wt);
    results.push(res);
    if (!res.passed) break; // fail fast, fail cheap
  }
  return results;
}

async function runStage(stage: GateStage, _task: Task, _wt: Worktree): Promise<GateResult> {
  switch (stage) {
    case "lint":
      // TODO: shell `eslint` in wt.path; auto-fix mechanical issues. 0 tokens.
      return ok(stage, "lint passed (placeholder)");
    case "typecheck":
      // TODO: shell `tsc --noEmit` in wt.path. 0 tokens.
      return ok(stage, "typecheck passed (placeholder)");
    case "test":
      // TODO: shell the repo's test runner (vitest/jest) in wt.path. 0 tokens.
      return ok(stage, "tests passed (placeholder)");
    case "review":
      // TODO: LLM review of the diff via the Claude API (~20–60k tokens). Only runs if 1–3 pass.
      return ok(stage, "review passed (placeholder)", 0, 0);
  }
}

function ok(stage: GateStage, detail: string, tokensIn = 0, tokensOut = 0): GateResult {
  return { stage, passed: true, detail, tokensIn, tokensOut };
}
