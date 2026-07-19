import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proxy /api to the Fastify server so the board and SSE stream work in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5319,
    host: true, // reachable by a teammate over LAN — NFR-3
    proxy: {
      "/api": { target: "http://localhost:4319", changeOrigin: true },
    },
  },
});
