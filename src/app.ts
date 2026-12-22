import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { MagpieConfig } from "./config.ts";
import { findModels, loadModels, probeMany, type Fetcher, type Model } from "./core.ts";
import { fingerprintRequestSchema, probeRequestSchema, searchOptionsSchema, type ProbeEvent } from "./contracts.ts";
import { FingerprintError, runFingerprint } from "./fingerprint.ts";
import { enrichProviderPlatforms, loadProviderInfo, type ProviderInfo } from "./provider-info.ts";

export type AppEnv = { Bindings: { incoming?: { socket: { localPort?: number } } } };

export const localOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header("cache-control", "no-store");
  c.header("x-content-type-options", "nosniff");
  const url = new URL(c.req.url);
  const port = c.env?.incoming?.socket.localPort;
  const origin = c.req.header("origin");
  if (!["127.0.0.1", "localhost"].includes(url.hostname) ||
      c.req.header("host") !== url.host ||
      (port !== undefined && url.port !== String(port)) ||
      (origin && origin !== url.origin)) {
    return c.json({ error: "仅允许本机同源访问" }, 403);
  }
  await next();
};

export function createApp(config: MagpieConfig, initialModels: Model[], fetcher: Fetcher = fetch, fingerprint = runFingerprint, loadProviders = loadProviderInfo) {
  const app = new Hono<AppEnv>();
  let models = initialModels.filter((model) => model.provider.toLowerCase() !== "auto");
  let busy = false;
  let providerInfo: Promise<ProviderInfo[]> | undefined;
  let providerPlatforms: Promise<ProviderInfo[]> | undefined;

  app.use("*", localOnly);
  app.onError((_error, c) => c.json({ error: "请求失败；请检查 Magpie 连接" }, 500));
  app.notFound((c) => c.json({ error: "未找到接口" }, 404));

  app.get("/api/models", (c) => {
    const parsed = searchOptionsSchema.safeParse({ query: c.req.query("q"), mode: c.req.query("match") ?? "normalized-contains", provider: c.req.query("provider") });
    if (!parsed.success) return c.json({ error: parsed.error.issues[0].message }, 400);
    const filtered = findModels(models, parsed.data);
    return c.json({ models: filtered, total: models.length, providers: [...new Set(models.map((model) => model.provider))].sort() });
  });

  app.get("/api/providers", async (c) => {
    providerInfo ??= loadProviders(config, [...new Set(models.map((model) => model.provider))]);
    if (c.req.query("include") === "platform") {
      providerPlatforms ??= providerInfo.then((providers) => enrichProviderPlatforms(providers, fetcher));
      return c.json({ providers: await providerPlatforms });
    }
    return c.json({ providers: await providerInfo });
  });

  app.post("/api/refresh", async (c) => {
    models = (await loadModels(config, fetcher)).filter((model) => model.provider.toLowerCase() !== "auto");
    providerInfo = undefined;
    providerPlatforms = undefined;
    return c.json({ count: models.length });
  });

  app.post("/api/probe", bodyLimit({ maxSize: 65536, onError: (c) => c.json({ error: "请求 JSON 无效或过大" }, 400) }), async (c) => {
    if (!c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "需要 application/json" }, 415);
    let body: unknown;
    try { body = await c.req.json(); }
    catch { return c.json({ error: "请求 JSON 无效或过大" }, 400); }
    const parsed = probeRequestSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: "探测参数无效", fields: parsed.error.flatten().fieldErrors }, 400);
    const { modelIds: ids, ...options } = parsed.data;
    if (ids.some((id) => !models.some((model) => model.id === id))) return c.json({ error: "模型不在当前目录中" }, 400);
    if (busy) return c.json({ error: "已有探测或指纹检查正在进行" }, 409);
    busy = true;
    let disconnected = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: ProbeEvent) => {
          if (!disconnected) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        };
        try {
          await probeMany(config, ids, options, fetcher, send, (modelId) => send({ type: "started", modelId }));
          if (!disconnected) controller.close();
        } catch {
          if (!disconnected) controller.error(new Error("探测失败"));
        } finally { busy = false; }
      },
      // A disconnected browser does not cancel an already-started batch.
      cancel() { disconnected = true; },
    });
    c.header("content-type", "application/x-ndjson; charset=utf-8");
    return c.body(stream);
  });
  app.post("/api/fingerprint", bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: "请求 JSON 无效或过大" }, 400) }), async (c) => {
    if (!c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "需要 application/json" }, 415);
    let body: unknown;
    try { body = await c.req.json(); }
    catch { return c.json({ error: "请求 JSON 无效或过大" }, 400); }
    const parsed = fingerprintRequestSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: "指纹检查参数无效" }, 400);
    const { modelId } = parsed.data;
    if (!models.some((model) => model.id === modelId)) return c.json({ error: "模型不在当前目录中" }, 400);
    if (busy) return c.json({ error: "已有探测或指纹检查正在进行" }, 409);
    busy = true;
    try { return c.json(await fingerprint(config, modelId, c.req.raw.signal)); }
    catch (error) { return c.json({ error: error instanceof FingerprintError ? error.message : "指纹检查失败，请稍后重试" }, 502); }
    finally { busy = false; }
  });
  return app;
}
