import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// Load the monorepo-root .env regardless of cwd (the server runs from
// apps/server, but .env lives at the repo root next to .env.example).
const here = dirname(fileURLToPath(import.meta.url)); // apps/server/src
loadEnv({ path: resolve(here, "../../../.env") });
loadEnv(); // also pick up a local ./.env if present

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
