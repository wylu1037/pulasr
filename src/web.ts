import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.ts";
import type { MagpieConfig } from "./config.ts";
import type { Fetcher, Model } from "./core.ts";

const WEB_DIRECTORY = fileURLToPath(new URL("../dist/web", import.meta.url));

export function createWebServer(config: MagpieConfig, initialModels: Model[], fetcher: Fetcher = fetch, directory = WEB_DIRECTORY) {
  if (!existsSync(join(directory, "index.html"))) throw new Error("缺少前端构建产物；请先运行 pnpm build，开发时使用 pnpm dev");
  const app = createApp(config, initialModels, fetcher);
  app.get("/", (c, next) => {
    c.header("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    return next();
  }, serveStatic({ path: join(directory, "index.html") }));
  app.get("/assets/*", serveStatic({ root: directory }));
  return createServer(getRequestListener(app.fetch, { overrideGlobalObjects: false }));
}
