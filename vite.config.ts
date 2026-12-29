import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";
import meetingTitlesHandler from "./api/meeting-titles.ts";
import contentTitlesHandler from "./api/content-titles.ts";
import timetablesHandler from "./api/timetables.ts";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "meeting-titles-api",
      configureServer(server) {
        server.middlewares.use("/api/meeting-titles", (request, response, next) => {
          void meetingTitlesHandler(request, response).catch(next);
        });
      },
    },
    {
      name: "timetables-api",
      configureServer(server) {
        server.middlewares.use("/api/timetables", (request, response, next) => {
          void timetablesHandler(request, response).catch(next);
        });
      },
    },
    {
      name: "content-titles-api",
      configureServer(server) {
        server.middlewares.use("/api/content-titles", (request, response, next) => {
          void contentTitlesHandler(request, response).catch(next);
        });
      },
    },
  ],
});
