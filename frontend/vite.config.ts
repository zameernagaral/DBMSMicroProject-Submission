import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import vql from "../docs/design/vql.json";
import { securityHeaders } from "./src/lib/security-headers.mjs";

const isKit = (url = "") => /^\/dev\/kit\/?(?:\?|$)/i.test(url);

function devKitBoundary(): Plugin {
  return {
    name: "arena-dev-kit-boundary",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (isKit(request.url)) response.setHeader("X-Robots-Tag", "noindex");
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        if (
          !isKit(request.url) ||
          !["GET", "HEAD"].includes(request.method ?? "")
        )
          return next();
        const page = resolve(
          server.config.root,
          server.config.build.outDir,
          "index.html",
        );
        response.writeHead(404, {
          ...server.config.preview.headers,
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex",
        });
        if (request.method === "HEAD") response.end();
        else
          createReadStream(page)
            .on("error", () => response.end())
            .pipe(response);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const { VITE_API_URL } = loadEnv(mode, process.cwd(), "VITE_");
  const url = new URL(vql.DEV_URL);
  return {
    plugins: [react(), devKitBoundary()],
    server: {
      host: url.hostname,
      port: Number(url.port),
      strictPort: true,
      headers: securityHeaders({
        development: true,
        apiUrl: VITE_API_URL || "http://localhost:3000/api",
      }),
    },
    preview: { headers: securityHeaders({ apiUrl: VITE_API_URL }) },
  };
});
