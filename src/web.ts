import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import type { MiddlewareHandler } from "hono";
import { getMimeType } from "hono/utils/mime";
import { createApp } from "./app.ts";
import type { MagpieConfig } from "./config.ts";
import type { Fetcher, Model } from "./core.ts";
import { embedded } from "./embedded.ts";

const WEB_DIRECTORY = fileURLToPath(new URL("../dist/web", import.meta.url));

export function createWebServer(config: MagpieConfig, initialModels: Model[], fetcher: Fetcher = fetch, directory = WEB_DIRECTORY) {
  const index = embedded.web?.["/"] ?? join(directory, "index.html");
  if (!existsSync(index)) throw new Error("Web assets not found. Run pnpm build first, or use pnpm dev for development.");
  const app = createApp(config, initialModels, fetcher);
  // Read embedded files directly: the Node stream adapter cannot stream Bun virtual files.
  const serveEmbedded: MiddlewareHandler = async (c, next) => {
    const path = embedded.web?.[c.req.path];
    if (!path) return next();
    c.header("content-type", getMimeType(path) ?? "application/octet-stream");
    return c.body(new Uint8Array(await readFile(path)));
  };
  app.get("/", (c, next) => {
    c.header("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    return next();
  }, embedded.web ? serveEmbedded : serveStatic({ path: index }));
  if (embedded.web) {
    app.get("/assets/*", serveEmbedded);
  } else {
    app.get("/assets/*", serveStatic({ root: directory }));
  }
  return createServer(getRequestListener(app.fetch, { overrideGlobalObjects: false }));
}
