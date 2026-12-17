import compression from "compression";
import express from "express";
import { createServer as createHttpServer } from "http";
import morgan from "morgan";
import { createServer as createNetServer } from "net";

// Short-circuit the type-checking of the built output.
const BUILD_PATH = "./build/server/index.js";
const DEVELOPMENT = process.env.NODE_ENV === "development";
const PORT = Number.parseInt(process.env.PORT || "3000");
if (Number.isNaN(PORT)) {
  throw new Error(`Invalid PORT "${process.env.PORT}" — must be a number.`);
}

function resolveSiteUrl(port: number): string {
  if (DEVELOPMENT) return `http://localhost:${port}`;
  const url = process.env.VITE_SITE_URL;
  if (!url) {
    throw new Error("VITE_SITE_URL is required in production (e.g. https://vanya2h.me) — refusing to start.");
  }
  return url.replace(/\/+$/, "");
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createNetServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    // Bind to 0.0.0.0 (same as app.listen default) so the probe is accurate.
    server.listen(port);
  });
}

async function findAvailablePort(start: number): Promise<number> {
  for (let port = start; port < start + 20; port++) {
    if (await isPortAvailable(port)) return port;
  }
  throw new Error(`No available port found in range ${start}–${start + 19}.`);
}

const availablePort = await findAvailablePort(PORT);
if (availablePort !== PORT) {
  console.warn(`Port ${PORT} is in use — using ${availablePort} instead.`);
}

const SITE_URL = resolveSiteUrl(availablePort);

const app = express();

app.use(compression());
app.disable("x-powered-by");

// Hashed build output: the filename changes with the content, so cache forever.
// Must come before the general static handler, which would otherwise serve
// these files first with the short TTL.
app.use(
  "/assets",
  express.static("build/client/assets", {
    immutable: true,
    maxAge: "1y",
  }),
);

// Everything else in public/ keeps a stable URL: cache briefly, then
// revalidate with the ETag/Last-Modified express.static sends.
app.use(
  express.static("build/client", {
    maxAge: DEVELOPMENT ? 0 : "1h",
    setHeaders: (res) => {
      if (!DEVELOPMENT) res.setHeader("Cache-Control", "public, max-age=3600, must-revalidate");
    },
  }),
);

// Create the HTTP server up front so Vite HMR can share it rather than
// opening its own WebSocket server on a separate port.
const httpServer = createHttpServer(app);

if (DEVELOPMENT) {
  console.log("Starting development server");
  const viteDevServer = await import("vite").then((vite) =>
    vite.createServer({
      server: { middlewareMode: true, hmr: { server: httpServer } },
    }),
  );

  app.use(viteDevServer.middlewares);
  // Rebuild the handler only when Vite hot-reloads the module (a new `source`
  // object), not on every request.
  let cachedSource: unknown;
  let cachedApp: express.Express;
  app.use(async (req, res, next) => {
    try {
      const source = await viteDevServer.ssrLoadModule("./server/app.ts");
      if (source !== cachedSource) {
        cachedSource = source;
        cachedApp = source.createApp(SITE_URL);
      }
      return await cachedApp(req, res, next);
    } catch (error) {
      if (typeof error === "object" && error instanceof Error) {
        viteDevServer.ssrFixStacktrace(error);
      }
      next(error);
    }
  });
} else {
  console.log("Starting production server");

  app.use(morgan("tiny"));
  app.use(await import(BUILD_PATH).then((mod) => mod.createApp(SITE_URL)));
}

httpServer.listen(availablePort, () => {
  console.log(`Server is running on http://localhost:${availablePort}`);
});
