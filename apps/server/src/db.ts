import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Blocker, BoardState, Run, Task, TokenBudget } from "@crew-deck/shared";
import { config } from "./config.js";

// SQLite: local, zero-config, synchronous — PLAN.md D-6. Schema mirrors §13.
mkdirSync(dirname(config.dbPath), { recursive: true });
const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    repo TEXT NOT NULL,
    title TEXT NOT NULL,
    prompt TEXT NOT NULL,
    state TEXT NOT NULL,
    branch TEXT,
    worktree_id TEXT,
    model TEXT NOT NULL,
    created_at TEXT NOT NULL,
    landed_at TEXT,
    tokens_in INTEGER NOT NULL DEFAULT 0,
    tokens_out INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS blockers (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    type TEXT NOT NULL,
    cause_task_id TEXT,
    cause_commit TEXT,
    symptom TEXT NOT NULL,
    blast_radius TEXT NOT NULL DEFAULT '[]',
    state TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    stage TEXT NOT NULL,
    tokens_in INTEGER NOT NULL DEFAULT 0,
    tokens_out INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    outcome TEXT
  );
`);

// ---- row mappers -----------------------------------------------------------

type TaskRow = {
  id: string; repo: string; title: string; prompt: string; state: string;
  branch: string | null; worktree_id: string | null; model: string;
  created_at: string; landed_at: string | null; tokens_in: number; tokens_out: number;
};

function toTask(r: TaskRow): Task {
  return {
    id: r.id, repo: r.repo, title: r.title, prompt: r.prompt,
    state: r.state as Task["state"], branch: r.branch ?? undefined,
    worktreeId: r.worktree_id ?? undefined, model: r.model,
    createdAt: r.created_at, landedAt: r.landed_at ?? undefined,
    tokensIn: r.tokens_in, tokensOut: r.tokens_out,
  };
}

// ---- tasks -----------------------------------------------------------------

export function insertTask(t: Task): void {
  db.prepare(
    `INSERT INTO tasks (id, repo, title, prompt, state, branch, worktree_id, model, created_at, landed_at, tokens_in, tokens_out)
     VALUES (@id, @repo, @title, @prompt, @state, @branch, @worktreeId, @model, @createdAt, @landedAt, @tokensIn, @tokensOut)`,
  ).run({ ...t, branch: t.branch ?? null, worktreeId: t.worktreeId ?? null, landedAt: t.landedAt ?? null });
}

export function updateTask(id: string, patch: Partial<Task>): Task | undefined {
  const cur = getTask(id);
  if (!cur) return undefined;
  const next = { ...cur, ...patch };
  db.prepare(
    `UPDATE tasks SET state=@state, branch=@branch, worktree_id=@worktreeId, landed_at=@landedAt,
       tokens_in=@tokensIn, tokens_out=@tokensOut WHERE id=@id`,
  ).run({ ...next, branch: next.branch ?? null, worktreeId: next.worktreeId ?? null, landedAt: next.landedAt ?? null });
  return next;
}

export function getTask(id: string): Task | undefined {
  const r = db.prepare(`SELECT * FROM tasks WHERE id=?`).get(id) as TaskRow | undefined;
  return r ? toTask(r) : undefined;
}

export function listTasks(): Task[] {
  return (db.prepare(`SELECT * FROM tasks ORDER BY created_at DESC`).all() as TaskRow[]).map(toTask);
}

// ---- blockers --------------------------------------------------------------

export function upsertBlocker(b: Blocker): void {
  db.prepare(
    `INSERT INTO blockers (id, task_id, type, cause_task_id, cause_commit, symptom, blast_radius, state, created_at)
     VALUES (@id, @taskId, @type, @causeTaskId, @causeCommit, @symptom, @blastRadius, @state, @createdAt)
     ON CONFLICT(id) DO UPDATE SET state=@state, blast_radius=@blastRadius, symptom=@symptom`,
  ).run({ ...b, causeTaskId: b.causeTaskId ?? null, causeCommit: b.causeCommit ?? null, blastRadius: JSON.stringify(b.blastRadius) });
}

export function listBlockers(): Blocker[] {
  const rows = db.prepare(`SELECT * FROM blockers WHERE state != 'resolved' ORDER BY created_at DESC`).all() as any[];
  return rows.map((r) => ({
    id: r.id, taskId: r.task_id, type: r.type, causeTaskId: r.cause_task_id ?? undefined,
    causeCommit: r.cause_commit ?? undefined, symptom: r.symptom,
    blastRadius: JSON.parse(r.blast_radius), state: r.state, createdAt: r.created_at,
  }));
}

// ---- runs (token meter) ----------------------------------------------------

export function insertRun(r: Run): void {
  db.prepare(
    `INSERT INTO runs (id, task_id, stage, tokens_in, tokens_out, started_at, ended_at, outcome)
     VALUES (@id, @taskId, @stage, @tokensIn, @tokensOut, @startedAt, @endedAt, @outcome)`,
  ).run({ ...r, endedAt: r.endedAt ?? null, outcome: r.outcome ?? null });
}

/** Team token spend today, for the board meter — FR-8. */
export function teamSpentToday(): number {
  const today = new Date().toISOString().slice(0, 10);
  const row = db
    .prepare(`SELECT COALESCE(SUM(tokens_in + tokens_out),0) AS total FROM runs WHERE substr(started_at,1,10)=?`)
    .get(today) as { total: number };
  return row.total;
}

// ---- board snapshot --------------------------------------------------------

export function boardState(): BoardState {
  const budget: TokenBudget = {
    perTaskCap: config.taskTokenBudget,
    teamSpentToday: teamSpentToday(),
    teamCapToday: null, // TODO: make configurable
  };
  return { tasks: listTasks(), blockers: listBlockers(), budget };
}
