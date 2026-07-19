import { useState } from "react";
import type { Task, TaskState } from "@crew-deck/shared";
import { createTask, useBoard } from "./api.js";

// Board columns group task states — PLAN.md §7.
const COLUMNS: { title: string; states: TaskState[] }[] = [
  { title: "Running", states: ["queued", "running", "gating"] },
  { title: "Landing", states: ["queued_to_land", "landing"] },
  { title: "Blocked", states: ["blocked"] },
  { title: "Landed", states: ["landed"] },
];

const STATE_BADGE: Record<TaskState, string> = {
  queued: "badge-ghost",
  running: "badge-info",
  gating: "badge-warning",
  queued_to_land: "badge-secondary",
  landing: "badge-secondary",
  blocked: "badge-error",
  landed: "badge-success",
};

export function App() {
  const { board, connected } = useBoard();

  return (
    <div className="min-h-screen bg-base-200 text-base-content">
      <TopBar connected={connected} spent={board.budget.teamSpentToday} cap={board.budget.perTaskCap} />
      <main className="mx-auto max-w-7xl p-4 lg:p-6 space-y-6">
        <Dispatch />
        {board.blockers.length > 0 && <BlockersBoard blockers={board.blockers} />}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const tasks = board.tasks.filter((t) => col.states.includes(t.state));
            return (
              <section key={col.title} className="space-y-2">
                <h2 className="text-xs uppercase tracking-wide opacity-60">
                  {col.title} <span className="opacity-50">({tasks.length})</span>
                </h2>
                {tasks.map((t) => (
                  <TaskCard key={t.id} task={t} />
                ))}
                {tasks.length === 0 && <div className="text-xs opacity-30 py-4">—</div>}
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}

function TopBar({ connected, spent, cap }: { connected: boolean; spent: number; cap: number }) {
  const pct = cap > 0 ? Math.min(100, Math.round((spent / cap) * 100)) : 0;
  return (
    <div className="navbar bg-base-100 border-b border-base-content/10 px-4 lg:px-6">
      <div className="navbar-start gap-3">
        <span className="text-xl font-bold">Crew&nbsp;Deck</span>
        <span className={`badge badge-sm ${connected ? "badge-success" : "badge-error"} badge-soft`}>
          {connected ? "live" : "offline"}
        </span>
      </div>
      <div className="navbar-end gap-2 text-xs">
        {/* FR-8: token meter */}
        <span className="opacity-60">tokens today</span>
        <progress className="progress progress-primary w-40" value={pct} max={100} />
        <span className="font-mono">{(spent / 1000).toFixed(0)}k</span>
      </div>
    </div>
  );
}

function Dispatch() {
  const [repo, setRepo] = useState("");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!repo || !title) return;
    setBusy(true);
    try {
      await createTask({ repo, title, prompt });
      setTitle("");
      setPrompt("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card bg-base-100 card-border">
      <div className="card-body p-4 gap-3 md:flex-row md:items-end">
        <label className="form-control md:w-56">
          <span className="label-text text-xs opacity-60">Repo</span>
          <input className="input input-bordered input-sm" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/name or path" />
        </label>
        <label className="form-control flex-1">
          <span className="label-text text-xs opacity-60">Task</span>
          <input className="input input-bordered input-sm" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="short title" />
        </label>
        <label className="form-control flex-1">
          <span className="label-text text-xs opacity-60">Prompt (optional)</span>
          <input className="input input-bordered input-sm" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="what the agent should do" />
        </label>
        <button className="btn btn-primary btn-sm" disabled={busy || !repo || !title}>
          {busy ? "Dispatching…" : "Dispatch"}
        </button>
      </div>
    </form>
  );
}

function TaskCard({ task }: { task: Task }) {
  return (
    <div className="card bg-base-100 card-border">
      <div className="card-body p-3 gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-sm">{task.title}</span>
          <span className={`badge badge-xs ${STATE_BADGE[task.state]}`}>{task.state.replace(/_/g, " ")}</span>
        </div>
        <div className="text-xs opacity-50 font-mono">{task.repo}</div>
        {(task.tokensIn > 0 || task.tokensOut > 0) && (
          <div className="text-[10px] opacity-40 font-mono">
            {((task.tokensIn + task.tokensOut) / 1000).toFixed(0)}k tok
          </div>
        )}
      </div>
    </div>
  );
}

// FR-6: the Blockers board — causal attribution + blast radius.
function BlockersBoard({ blockers }: { blockers: import("@crew-deck/shared").Blocker[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xs uppercase tracking-wide opacity-60">🔗 Blockers ({blockers.length})</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {blockers.map((b) => (
          <div key={b.id} className="card bg-error/10 border border-error/40">
            <div className="card-body p-3 gap-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Task {b.taskId}</span>
                <span className="badge badge-error badge-xs">{b.type.replace(/_/g, " ")}</span>
              </div>
              {b.causeTaskId && (
                <div>
                  <span className="opacity-50">Cause:</span> Task {b.causeTaskId}
                  {b.causeCommit && <span className="font-mono"> · {b.causeCommit.slice(0, 7)}</span>}
                </div>
              )}
              <div>
                <span className="opacity-50">Symptom:</span> {b.symptom}
              </div>
              {b.blastRadius.length > 0 && (
                <div>
                  <span className="opacity-50">Blocks:</span> {b.blastRadius.length} other task(s)
                </div>
              )}
              <div className="flex flex-wrap gap-1 mt-1">
                <button className="btn btn-xs btn-primary">Hand back to agent</button>
                <button className="btn btn-xs btn-ghost">I'll resolve</button>
                <button className="btn btn-xs btn-ghost">Re-gate</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
