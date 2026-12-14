import { defineConfig, loadEnv, type Plugin } from "vite";
import { fileURLToPath } from "node:url";
import { createCatalogProxy } from "./dev/tmdbProxy";

function catalogue(credential: string): Plugin {
  return {
    name: "shiori-development-catalogue",
    apply: "serve",
    configureServer(server) {
      const handle = createCatalogProxy(credential);
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/__dev/catalog")) return next();
        const controller = new AbortController();
        const abort = () => {
          if (!res.writableEnded) controller.abort();
        };
        req.on("aborted", abort);
        res.on("close", abort);
        try {
          // Fixed local base: never derive an upstream host from client input.
          const request = new Request(new URL(req.url, "http://localhost"), {
            method: req.method ?? "GET",
            signal: controller.signal,
          });
          const result = await handle(request);
          if (res.destroyed) return;
          res.statusCode = result.status;
          result.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await result.text());
        } catch {
          if (!res.destroyed) {
            res.statusCode = 502;
            res.end('{"error":"Catalogue unavailable."}');
          }
        } finally {
          req.off("aborted", abort);
          res.off("close", abort);
        }
      });
    },
  };
}
export default defineConfig(({ command, mode }) => ({
  // Only the server-side serve path loads this unprefixed variable.
  plugins:
    command === "serve"
      ? [
          catalogue(
            loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "TMDB_")
              .TMDB_API_KEY ?? "",
          ),
        ]
      : [],
  envPrefix: "VITE_",
  server: {
    host: "127.0.0.1",
    // Dedicated same-origin realm only; member integration remains a separate contract.
    proxy: { "/api": { target: "http://127.0.0.1:8080", changeOrigin: false } },
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.pem",
        "*.crt",
        "*.key",
        "**/.git/**",
        "**/dev/**",
        "**/vite.config.*",
      ],
    },
  },
}));
