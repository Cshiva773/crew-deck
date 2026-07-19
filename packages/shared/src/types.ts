// Shared domain types — the contract between server and web.
// Mirrors PLAN.md §13 (data model). Keep in sync with the DB schema in apps/server/src/db.ts.

/** Task lifecycle states — PLAN.md §7. */
export type TaskState =
  | "queued" // created, waiting for a worktree/agent
  | "running" // agent is coding in its worktree
  | "gating" // gate pipeline running (lint→typecheck→test→review)
  | "queued_to_land" // passed the gate, waiting in the merge queue
  | "landing" // rebasing onto main + re-gating
  | "landed" // merged to main, cleaned up
  | "blocked"; // stuck — see the linked Blocker

/** Gate stages, in execution order — FR-4. Stages 1–3 are deterministic (0 tokens). */
export type GateStage = "lint" | "typecheck" | "test" | "review";

/** Why a task is blocked — FR-6 / FR-13. */
export type BlockerType =
  | "merge_conflict" // textual clash on the same lines
  | "logic_break" // semantic: A's change broke B, no git conflict
  | "dependency_wait" // B needs A to land first
  | "human_decision" // gate flagged something needing judgment
  | "environmental"; // flaky test, missing env, broken build

export type BlockerState = "open" | "resolving" | "resolved";

/** A unit of parallel work — PLAN.md §13. */
export interface Task {
  id: string;
  repo: string;
  title: string;
  prompt: string;
  state: TaskState;
  branch?: string;
  worktreeId?: string;
  model: string;
  createdAt: string; // ISO
  landedAt?: string; // ISO
  tokensIn: number;
  tokensOut: number;
}

/** A blocker with a typed cause and blast radius — the heart of the Blockers board (FR-6). */
export interface Blocker {
  id: string;
  taskId: string; // the blocked task
  type: BlockerType;
  causeTaskId?: string; // the culprit task ("who broke whom")
  causeCommit?: string; // the culprit commit
  symptom: string; // e.g. "3 tests fail: getUser is not a function"
  blastRadius: string[]; // other task ids this blocker is delaying
  state: BlockerState;
  createdAt: string; // ISO
}

/** One run record (a stage or an agent burst) for the token meter / observability — FR-8 / NFR-8. */
export interface Run {
  id: string;
  taskId: string;
  stage: GateStage | "scout" | "agent" | "rebase" | "cleanup";
  tokensIn: number;
  tokensOut: number;
  startedAt: string;
  endedAt?: string;
  outcome?: "pass" | "fail" | "done" | "error";
}

/** Result of one gate stage — FR-4. */
export interface GateResult {
  stage: GateStage;
  passed: boolean;
  detail: string;
  tokensIn: number;
  tokensOut: number;
}

/** Team token budget snapshot for the board meter — FR-8. */
export interface TokenBudget {
  perTaskCap: number;
  teamSpentToday: number;
  teamCapToday: number | null;
}

/** The full board snapshot pushed to the cockpit — FR-11. */
export interface BoardState {
  tasks: Task[];
  blockers: Blocker[];
  budget: TokenBudget;
}

/** SSE events streamed to the cockpit — FR-11. */
export type ServerEvent =
  | { type: "board"; state: BoardState }
  | { type: "task"; task: Task }
  | { type: "blocker"; blocker: Blocker }
  | { type: "log"; taskId: string; message: string };

/** Payload to create/dispatch a task — FR-1. */
export interface CreateTaskInput {
  repo: string;
  title: string;
  prompt: string;
}
