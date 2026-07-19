import { useEffect, useRef, useState } from "react";
import type { BoardState, CreateTaskInput, ServerEvent, Task, Blocker } from "@crew-deck/shared";

const EMPTY: BoardState = {
  tasks: [],
  blockers: [],
  budget: { perTaskCap: 0, teamSpentToday: 0, teamCapToday: null },
};

/**
 * Live board via SSE (FR-11 / PLAN.md D-5). The board state is entirely
 * server-pushed — "state comes to you", no polling.
 */
export function useBoard(): { board: BoardState; connected: boolean } {
  const [board, setBoard] = useState<BoardState>(EMPTY);
  const [connected, setConnected] = useState(false);
  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      const evt = JSON.parse(e.data) as ServerEvent;
      if (evt.type === "board") {
        setBoard(evt.state);
      } else if (evt.type === "task") {
        setBoard((b) => ({ ...b, tasks: upsert(b.tasks, evt.task) }));
      } else if (evt.type === "blocker") {
        setBoard((b) => ({ ...b, blockers: upsertBlocker(b.blockers, evt.blocker) }));
      }
    };
    return () => es.close();
  }, []);

  return { board, connected };
}

function upsert(tasks: Task[], t: Task): Task[] {
  const i = tasks.findIndex((x) => x.id === t.id);
  if (i === -1) return [t, ...tasks];
  const copy = tasks.slice();
  copy[i] = t;
  return copy;
}

function upsertBlocker(blockers: Blocker[], b: Blocker): Blocker[] {
  const i = blockers.findIndex((x) => x.id === b.id);
  if (i === -1) return [b, ...blockers];
  const copy = blockers.slice();
  copy[i] = b;
  return copy;
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`dispatch failed: ${res.status}`);
  return res.json();
}
