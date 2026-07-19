import type { FastifyInstance } from "fastify";
import type { CreateTaskInput } from "@crew-deck/shared";
import { boardState } from "../db.js";
import { bus } from "../bus.js";
import { dispatchTask } from "../engine.js";

export async function taskRoutes(app: FastifyInstance) {
  // FR-11: full board snapshot (initial load; live updates come over SSE).
  app.get("/api/board", async () => boardState());

  // FR-1: dispatch a task.
  app.post<{ Body: CreateTaskInput }>("/api/tasks", async (req, reply) => {
    const { repo, title, prompt } = req.body ?? ({} as CreateTaskInput);
    if (!repo || !title) {
      return reply.code(400).send({ error: "repo and title are required" });
    }
    const task = dispatchTask({ repo, title, prompt: prompt ?? "" });
    return reply.code(201).send(task);
  });

  // FR-11: Server-Sent Events stream — the live board feed (PLAN.md D-5).
  app.get("/api/events", (req, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    // Send the current board immediately, then stream deltas.
    reply.raw.write(`data: ${JSON.stringify({ type: "board", state: boardState() })}\n\n`);

    const off = bus.onEvent((evt) => {
      reply.raw.write(`data: ${JSON.stringify(evt)}\n\n`);
    });
    // Heartbeat so proxies keep the connection open.
    const hb = setInterval(() => reply.raw.write(`: ping\n\n`), 15_000);

    req.raw.on("close", () => {
      clearInterval(hb);
      off();
    });
  });
}
