import type { Task } from "@crew-deck/shared";
import type { Worktree } from "./worktree.js";
import { config } from "./config.js";

/**
 * Claude-Code agent driver — FR-3 / PLAN.md D-4.
 * Each task runs an autonomous coding agent (Claude Agent SDK) inside its
 * worktree, with Read/Write/Edit/Bash tools, guided by RULES.md + memory/.
 *
 * SKELETON: the real driver dynamically imports @anthropic-ai/claude-agent-sdk
 * and streams a `query()` scoped to wt.path. Wired in a later slice; for now
 * it no-ops so the pipeline flows and the board demonstrates the lifecycle.
 * When wiring: `pnpm --filter @crew-deck/server add @anthropic-ai/claude-agent-sdk`.
 */

export interface AgentResult {
  ok: boolean;
  tokensIn: number;
  tokensOut: number;
  summary: string;
}

export async function runAgent(task: Task, wt: Worktree): Promise<AgentResult> {
  if (!config.hasAnthropicKey) {
    // No key yet — surface clearly instead of pretending to code.
    return { ok: true, tokensIn: 0, tokensOut: 0, summary: "no ANTHROPIC_API_KEY set; agent skipped (placeholder)" };
  }

  // TODO: real implementation, e.g.
  //   const { query } = await import("@anthropic-ai/claude-agent-sdk");
  //   const run = query({
  //     prompt: buildPrompt(task),          // ticket + RULES.md + memory/ recall
  //     options: { cwd: wt.path, model: config.model, /* Read/Write/Edit/Bash */ },
  //   });
  //   accumulate usage from stream events; enforce config.taskTokenBudget (task_budget).
  //   Cache repo context so parallel agents + re-gates read at ~0.1x (PLAN.md §9/§10 L1).
  void task;
  void wt;
  return { ok: true, tokensIn: 0, tokensOut: 0, summary: "agent run (placeholder — SDK not yet wired)" };
}
