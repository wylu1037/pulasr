import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.ts";
import type { Fetcher } from "../src/core.ts";
import { completion as success } from "./fixtures/pi-streams.ts";

const config = { baseUrl: "http://mock/v1", headers: { authorization: "Bearer offline-secret" } };
const models = [
  { id: "a/first", name: "", provider: "a", owner: "a" },
  { id: "b/second", name: "", provider: "b", owner: "b" },
];
const origin = "http://127.0.0.1:5173";
function request(app: ReturnType<typeof createApp>, path: string, init: RequestInit = {}) {
  return app.request(origin + path, { ...init, headers: { host: "127.0.0.1:5173", origin, ...init.headers } });
}
const probe = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("Web catalog excludes auto from models, providers, totals and probes after refresh", async () => {
  const hidden = { id: "auto/first", name: "Automatic", provider: "auto", owner: "auto" };
  let calls = 0;
  const app = createApp(config, [...models, hidden], async () => {
    calls++;
    return Response.json({ data: [{ id: "auto/next" }, { id: "AUTO/next" }, { id: "c/third" }] });
  });
  assert.deepEqual(await (await request(app, "/api/models")).json(), { models, total: 2, providers: ["a", "b"] });
  assert.deepEqual((await (await request(app, "/api/models?provider=auto")).json()).models, []);
  assert.equal((await request(app, "/api/probe", probe({ modelIds: [hidden.id] }))).status, 400);
  assert.equal(calls, 0);
  assert.deepEqual(await (await request(app, "/api/refresh", { method: "POST" })).json(), { count: 1 });
  const refreshed = await (await request(app, "/api/models")).json();
  assert.deepEqual(refreshed.models.map((model: { id: string }) => model.id), ["c/third"]);
  assert.deepEqual(refreshed.providers, ["c"]);
  assert.equal(refreshed.total, 1);
  assert.equal(calls, 1);
});

test("Web search defaults to normalized partial names and IDs while keeping exact modes available", async () => {
  const catalog = [
    { id: "a/gpt-6-astra", name: "First Model", provider: "a", owner: "a" },
    { id: "b/model-2", name: "DeepSeek Flash", provider: "b", owner: "b" },
  ];
  const app = createApp(config, catalog, async () => { throw new Error("search must not probe"); });
  const search = async (params: Record<string, string>) => (await (await request(app, "/api/models?" + new URLSearchParams(params))).json()).models;
  assert.deepEqual(await search({ q: "GPT 6" }), [catalog[0]]);
  assert.deepEqual(await search({ q: "seek fl" }), [catalog[1]]);
  assert.deepEqual(await search({ q: "MODEL 2" }), [catalog[1]]);
  assert.deepEqual(await search({ q: "gpt", provider: "b" }), []);
  assert.deepEqual(await search({ q: "gpt", provider: "a" }), [catalog[0]]);
  assert.deepEqual(await search({ q: "gpt", match: "strict" }), []);
  assert.deepEqual(await search({ q: "gpt 6", match: "contains" }), []);
  assert.deepEqual(await search({ q: "---" }), []);
});

test("provider names are available while platform detection is pending and both responses are cached", async () => {
  const providers = [{ id: "a", name: "Alpha", enabled: true, website: "https://relay.example" }];
  let reads = 0;
  let lookups = 0;
  let release!: () => void;
  let started!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const lookupStarted = new Promise<void>((resolve) => { started = resolve; });
  const app = createApp(config, models, async () => {
    lookups++; started();
    await pending;
    return new Response("<head><title>New API</title></head>", { headers: { "content-type": "text/html" } });
  }, undefined, async () => { reads++; return providers; });
  assert.deepEqual(await (await request(app, "/api/providers")).json(), { providers });
  assert.equal(lookups, 0);
  const enriched = request(app, "/api/providers?include=platform");
  const concurrent = request(app, "/api/providers?include=platform");
  try {
    await lookupStarted;
    assert.deepEqual(await (await request(app, "/api/providers")).json(), { providers });
    assert.equal(reads, 1);
    assert.equal(lookups, 1);
  } finally { release(); }
  for (const response of await Promise.all([enriched, concurrent, request(app, "/api/providers?include=platform")])) {
    assert.deepEqual(await response.json(), { providers: [{ ...providers[0], platform: "new-api" }] });
  }
  assert.equal(lookups, 1);
  assert.deepEqual(await (await request(app, "/api/providers")).json(), { providers });
});

test("refresh replaces provider metadata and an older platform lookup cannot replace its cache", async () => {
  let reads = 0;
  let lookups = 0;
  let release!: () => void;
  let started!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const lookupStarted = new Promise<void>((resolve) => { started = resolve; });
  const current = [{ id: "c", name: "Current", enabled: true, website: "https://current.example" }];
  const app = createApp(config, models, async (url) => {
    if (url === config.baseUrl + "/models") return Response.json({ data: [{ id: "c/third" }] });
    lookups++;
    if (url === "https://old.example/") { started(); await pending; }
    return new Response("<head><title>New API</title></head>", { headers: { "content-type": "text/html" } });
  }, undefined, async (_config, ids) => {
    reads++;
    return ids.includes("c") ? current : [{ id: "a", name: "Old", enabled: true, website: "https://old.example" }];
  });
  const old = request(app, "/api/providers?include=platform");
  try {
    await lookupStarted;
    assert.equal((await request(app, "/api/refresh", { method: "POST" })).status, 200);
    assert.deepEqual(await (await request(app, "/api/providers")).json(), { providers: current });
    assert.deepEqual(await (await request(app, "/api/providers?include=platform")).json(), { providers: [{ ...current[0], platform: "new-api" }] });
  } finally { release(); }
  await old;
  assert.deepEqual(await (await request(app, "/api/providers?include=platform")).json(), { providers: [{ ...current[0], platform: "new-api" }] });
  assert.equal(reads, 2);
  assert.equal(lookups, 2);
});

test("API rejects invalid requests before any inference and keeps JSON errors", async () => {
  let calls = 0;
  const app = createApp(config, models, async () => { calls++; return success(); });
  const cases: [string, RequestInit, number][] = [
    ["/api/models?match=unknown", {}, 400],
    ["/api/probe", probe({ modelIds: [] }), 400],
    ["/api/probe", probe({ modelIds: ["missing"] }), 400],
    ["/api/probe", probe({ modelIds: Array(101).fill("a/first") }), 400],
    ["/api/probe", probe({ modelIds: ["a/first"], concurrency: 5 }), 400],
    ["/api/probe", probe({ modelIds: ["a/first"], timeoutMs: 0 }), 400],
    ["/api/probe", probe({ modelIds: ["a/first"], timeoutMs: 360001 }), 400],
    ["/api/probe", probe({ modelIds: ["a/first"], concurrency: true }), 400],
    ["/api/probe", probe({ modelIds: ["a/first"], concurrency: "2" }), 400],
    ["/api/probe", probe({ modelIds: ["a/first"], timeoutMs: "20000" }), 400],
    ["/api/probe", { method: "POST", body: "{}" }, 415],
    ["/api/probe", { ...probe({}), body: "{" }, 400],
    ["/api/probe", probe({ padding: "x".repeat(65537) }), 400],
    ["/api/probe", { ...probe({}), headers: { "content-type": "application/json", "content-length": "65537" } }, 400],
    ["/api/models", { headers: { origin: "https://foreign.example" } }, 403],
    ["/api/models", { headers: { origin: "http://127.0.0.1:4321" } }, 403],
    ["/api/models", { headers: { host: "foreign.example" } }, 403],
    ["/api/missing", {}, 404],
  ];
  for (const [path, init, status] of cases) {
    const response = await request(app, path, init);
    assert.equal(response.status, status, path);
    assert.equal(typeof (await response.json()).error, "string");
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  assert.equal(calls, 0);
});

test("probe API accepts the six-minute timeout with an offline response", async () => {
  let calls = 0;
  const app = createApp(config, models, async () => { calls++; return success(); });
  const response = await request(app, "/api/probe", probe({ modelIds: ["a/first"], timeoutMs: 360000 }));
  assert.equal(response.status, 200);
  const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(events[0], { type: "started", modelId: "a/first" });
  assert.equal(events[1].status, "ok");
  assert.equal(calls, 1);
});

test("probe validation reports field names without echoing the submitted payload", async () => {
  const app = createApp(config, models, async () => { throw new Error("must not probe"); });
  const response = await request(app, "/api/probe", probe({ modelIds: ["a/first"], concurrency: "private-secret", timeoutMs: -1 }));
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, "探测参数无效");
  assert.deepEqual(Object.keys(body.fields).sort(), ["concurrency", "timeoutMs"]);
  assert.equal(JSON.stringify(body).includes("private-secret"), false);
});

test("refresh updates only its app catalog and masks upstream failures", async () => {
  let failed = false;
  const app = createApp(config, models, async () => {
    if (failed) throw new Error("offline-secret");
    return Response.json({ data: [{ id: "c/third" }] });
  });
  const other = createApp(config, models);
  assert.deepEqual(await (await request(app, "/api/refresh", { method: "POST" })).json(), { count: 1 });
  assert.equal((await (await request(app, "/api/models")).json()).models[0].id, "c/third");
  assert.equal((await (await request(other, "/api/models")).json()).total, 2);
  failed = true;
  const response = await request(app, "/api/refresh", { method: "POST" });
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "请求失败；请检查 Magpie 连接" });
  assert.equal((await (await request(app, "/api/models")).json()).total, 1);
});

test("probe streams each result immediately and blocks overlapping batches", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const requested: string[] = [];
  const fetcher: Fetcher = async (_url, init) => {
    const model = JSON.parse(String(init.body)).model;
    requested.push(model);
    if (model === "b/second") await gate;
    return success();
  };
  const app = createApp(config, models, fetcher);
  const response = await request(app, "/api/probe", probe({ modelIds: ["a/first", "b/second", "a/first"] }));
  assert.equal(response.headers.get("content-type"), "application/x-ndjson; charset=utf-8");
  const reader = response.body!.getReader();
  try {
    for (const modelId of ["a/first", "b/second"]) {
      const started = await reader.read();
      assert.deepEqual(JSON.parse(new TextDecoder().decode(started.value)), { type: "started", modelId });
    }
    const first = await reader.read();
    assert.equal(JSON.parse(new TextDecoder().decode(first.value)).modelId, "a/first");
    assert.equal(JSON.parse(new TextDecoder().decode(first.value)).status, "ok");
    assert.equal((await request(app, "/api/probe", probe({ modelIds: ["a/first"] }))).status, 409);
    release();
    const second = await reader.read();
    assert.equal(JSON.parse(new TextDecoder().decode(second.value)).modelId, "b/second");
    assert.equal(JSON.parse(new TextDecoder().decode(second.value)).status, "ok");
    assert.equal((await reader.read()).done, true);
    assert.deepEqual(requested, ["a/first", "b/second"]);
    const next = await request(app, "/api/probe", probe({ modelIds: ["a/first"] }));
    assert.equal(next.status, 200);
    await next.text();
  } finally { release(); reader.releaseLock(); }
});

test("queued probes only emit started when a worker is available", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const requested: string[] = [];
  const app = createApp(config, models, async (_url, init) => {
    const model = JSON.parse(String(init.body)).model;
    requested.push(model);
    if (model === "a/first") await gate;
    return success();
  });
  const response = await request(app, "/api/probe", probe({ modelIds: ["a/first", "b/second"], concurrency: 1 }));
  const reader = response.body!.getReader();
  const read = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value));
  try {
    assert.deepEqual(await read(), { type: "started", modelId: "a/first" });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(requested, ["a/first"]);
    release();
    assert.equal((await read()).status, "ok");
    assert.deepEqual(await read(), { type: "started", modelId: "b/second" });
    assert.equal((await read()).status, "ok");
    assert.equal((await reader.read()).done, true);
    assert.deepEqual(requested, ["a/first", "b/second"]);
  } finally { release(); reader.releaseLock(); }
});

test("disconnecting the result stream keeps the batch locked until probes finish", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const app = createApp(config, models, async () => { await gate; return success(); });
  const response = await request(app, "/api/probe", probe({ modelIds: ["a/first"] }));
  try {
    await response.body!.cancel();
    assert.equal((await request(app, "/api/probe", probe({ modelIds: ["a/first"] }))).status, 409);
  } finally { release(); }
  await new Promise((resolve) => setImmediate(resolve));
  const next = await request(app, "/api/probe", probe({ modelIds: ["a/first"] }));
  assert.equal(next.status, 200);
  await next.text();
});

test("fingerprint API accepts only catalog model IDs and rejects caller-supplied credentials", async () => {
  let calls = 0;
  const app = createApp(config, models, async () => { throw new Error("must not probe"); }, async (_config, modelId) => {
    calls++;
    return { modelId, elapsedMs: 10, samples: 3, candidates: [] };
  });
  const cases: [RequestInit, number][] = [
    [probe({}), 400], [probe({ modelId: "auto/model" }), 400], [probe({ modelId: "missing" }), 400],
    [probe({ modelId: "a/first", baseUrl: "https://other.example", apiKey: "secret" }), 400],
    [probe({ modelId: ["a/first"] }), 400], [probe({ modelId: "x".repeat(4097) }), 400],
    [{ ...probe({}), body: "{" }, 400], [{ method: "POST", body: "{}" }, 415],
    [{ ...probe({ modelId: "a/first" }), headers: { "content-type": "application/json", origin: "https://foreign.example" } }, 403],
  ];
  for (const [init, status] of cases) assert.equal((await request(app, "/api/fingerprint", init)).status, status);
  assert.equal(calls, 0);
  const response = await request(app, "/api/fingerprint", probe({ modelId: "a/first" }));
  assert.deepEqual(await response.json(), { modelId: "a/first", elapsedMs: 10, samples: 3, candidates: [] });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(calls, 1);
});

test("fingerprints and connectivity probes share a lock and release it on failure", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let started!: () => void;
  const entered = new Promise<void>((resolve) => { started = resolve; });
  const app = createApp(config, models, async () => success(), async () => {
    started(); await gate; throw new Error("offline-secret command and stderr");
  });
  const checking = request(app, "/api/fingerprint", probe({ modelId: "a/first" }));
  await entered;
  try {
    assert.equal((await request(app, "/api/fingerprint", probe({ modelId: "b/second" }))).status, 409);
    assert.equal((await request(app, "/api/probe", probe({ modelIds: ["a/first"] }))).status, 409);
  } finally { release(); }
  const response = await checking;
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: "指纹检查失败，请稍后重试" });
  const next = await request(app, "/api/probe", probe({ modelIds: ["a/first"] }));
  assert.equal(next.status, 200);
  await next.text();
});

test("active connectivity probes prevent fingerprint requests from starting", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let fingerprintCalls = 0;
  const app = createApp(config, models, async () => { await gate; return success(); }, async (_config, modelId) => {
    fingerprintCalls++;
    return { modelId, elapsedMs: 1, samples: 3, candidates: [] };
  });
  const response = await request(app, "/api/probe", probe({ modelIds: ["a/first"] }));
  try {
    assert.equal((await request(app, "/api/fingerprint", probe({ modelId: "a/first" }))).status, 409);
    assert.equal(fingerprintCalls, 0);
  } finally { release(); await response.text(); }
  assert.equal((await request(app, "/api/fingerprint", probe({ modelId: "a/first" }))).status, 200);
  assert.equal(fingerprintCalls, 1);
});
