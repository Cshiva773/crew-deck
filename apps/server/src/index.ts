import Fastify from "fastify";
import cors from "@fastify/cors";
import { config } from "./config.js";
import { taskRoutes } from "./routes/tasks.js";

const app = Fastify({ logger: true });

await app.register(cors, { origin: true });
await app.register(taskRoutes);

app.get("/api/health", async () => ({
  ok: true,
  model: config.model,
  hasAnthropicKey: config.hasAnthropicKey,
}));

app
  .listen({ port: config.port, host: "0.0.0.0" })
  .then(() => {
    app.log.info(`Crew Deck server on http://localhost:${config.port}`);
    if (!config.hasAnthropicKey) {
      app.log.warn("ANTHROPIC_API_KEY not set — agents will be skipped. Copy .env.example to .env.");
    }
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
