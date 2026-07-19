import "dotenv/config";

/** Central config, sourced from .env (see .env.example). */
export const config = {
  port: Number(process.env.PORT ?? 4319),
  model: process.env.CREW_DECK_MODEL ?? "claude-opus-4-8",
  cheapModel: process.env.CREW_DECK_MODEL_CHEAP ?? "claude-haiku-4-5",
  taskTokenBudget: Number(process.env.CREW_DECK_TASK_TOKEN_BUDGET ?? 400_000),
  blockerMaxRetries: Number(process.env.CREW_DECK_BLOCKER_MAX_RETRIES ?? 2),
  dbPath: process.env.CREW_DECK_DB ?? "./data/crew-deck.db",
  // Root where the worktree pool lives (treehouse model) — kept out of git.
  worktreeRoot: process.env.CREW_DECK_WORKTREE_ROOT ?? "./.crew-deck/worktrees",
  hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
} as const;
