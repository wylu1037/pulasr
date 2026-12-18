import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { isRecord, type MagpieConfig } from "./config.ts";
import { DEFAULT_OPTIONS, findModels, loadModels, probeMany, validateOptions, type Fetcher, type MatchMode, type Model } from "./core.ts";
import { PAGE } from "./page.ts";
import { loadProviderInfo, type ProviderInfo } from "./provider-info.ts";

function json(response: ServerResponse, code: number, body: unknown): void {
  response.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  response.end(JSON.stringify(body));
}

function readJson(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      if (tooLarge) return;
      body += chunk;
      if (body.length > 65536) { tooLarge = true; body = ""; reject(new Error("请求过大")); }
    });
    request.on("end", () => {
      if (tooLarge) return;
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error("JSON 格式无效")); }
    });
    request.on("error", reject);
  });
}

export function createWebServer(config: MagpieConfig, initialModels: Model[], fetcher: Fetcher = fetch) {
  let models = initialModels;
  let busy = false;
  let providerInfo: Promise<ProviderInfo[]> | undefined;
  return createServer((request, response) => {
    void (async () => {
      const port = request.socket.localPort;
      const hosts = ["127.0.0.1:" + port, "localhost:" + port];
      const host = request.headers.host ?? "";
      const origin = request.headers.origin;
      if (!hosts.includes(host) || (origin && origin !== "http://" + host)) {
        json(response, 403, { error: "仅允许本机同源访问" }); return;
      }
      const url = new URL(request.url ?? "/", "http://" + host);
      if (request.method === "GET" && url.pathname === "/") {
        response.writeHead(200, {
          "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
          "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; font-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
          "x-content-type-options": "nosniff",
        });
        response.end(PAGE); return;
      }
      if (request.method === "GET" && url.pathname === "/api/models") {
        let filtered: Model[];
        try {
          filtered = findModels(models, { query: url.searchParams.get("q") ?? "", mode: (url.searchParams.get("match") ?? "strict") as MatchMode, provider: url.searchParams.get("provider") ?? "" });
        } catch { json(response, 400, { error: "匹配模式无效" }); return; }
        json(response, 200, { models: filtered, total: models.length, providers: [...new Set(models.map((m) => m.provider))].sort() }); return;
      }
      if (request.method === "GET" && url.pathname === "/api/providers") {
        providerInfo ??= loadProviderInfo(config, [...new Set(models.map((model) => model.provider))], fetcher);
        json(response, 200, { providers: await providerInfo }); return;
      }
      if (request.method === "POST" && url.pathname === "/api/refresh") {
        models = await loadModels(config, fetcher);
        providerInfo = undefined;
        json(response, 200, { count: models.length }); return;
      }
      if (request.method === "POST" && url.pathname === "/api/probe") {
        if (!request.headers["content-type"]?.startsWith("application/json")) { json(response, 415, { error: "需要 application/json" }); return; }
        let body: unknown;
        try { body = await readJson(request); }
        catch { json(response, 400, { error: "请求 JSON 无效或过大" }); return; }
        if (!isRecord(body) || !Array.isArray(body.modelIds) || !body.modelIds.length || body.modelIds.length > 100) {
          json(response, 400, { error: "请选择 1–100 个模型" }); return;
        }
        const ids: string[] = [];
        for (const id of body.modelIds) {
          if (typeof id !== "string" || !models.some((m) => m.id === id)) { json(response, 400, { error: "模型不在当前目录中" }); return; }
          ids.push(id);
        }
        const options = { concurrency: Number(body.concurrency ?? DEFAULT_OPTIONS.concurrency), timeoutMs: Number(body.timeoutMs ?? DEFAULT_OPTIONS.timeoutMs) };
        try { validateOptions(options); }
        catch { json(response, 400, { error: "并发需为 1–4，超时需为 100–120000 ms" }); return; }
        if (busy) { json(response, 409, { error: "已有探测正在进行" }); return; }
        busy = true;
        response.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" });
        try {
          await probeMany(config, ids, options, fetcher, (result) => { if (!response.destroyed) response.write(JSON.stringify(result) + "\n"); });
        } finally { busy = false; response.end(); }
        return;
      }
      json(response, 404, { error: "未找到接口" });
    })().catch(() => {
      if (!response.headersSent) json(response, 500, { error: "请求失败；请检查 Magpie 连接" });
      else response.end();
    });
  });
}
