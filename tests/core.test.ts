import assert from "node:assert/strict";
import test from "node:test";
import { parseMagpieConfig, type MagpieConfig } from "../src/config.ts";
import { findModels, loadModels, probeMany, probeModel, type Fetcher, type Model } from "../src/core.ts";
import { completion as success } from "./fixtures/pi-streams.ts";

const config: MagpieConfig = { baseUrl: "http://mock/v1", headers: { authorization: "Bearer test-secret" } };
const models: Model[] = [
  { id: "route-a/gpt-6-astra", name: "", owner: "a", provider: "route-a" },
  { id: "route-b/gpt_6_astra", name: "", owner: "b", provider: "route-b" },
  { id: "route-a/deepseek/flash", name: "DeepSeek Flash", owner: "a", provider: "route-a" },
];

test("strict search accepts full ID or model name without broad partial matches", () => {
  assert.deepEqual(findModels(models, { query: "GPT-6-ASTRA" }), [models[0]]);
  assert.deepEqual(findModels(models, { query: "route-a/gpt-6-astra" }), [models[0]]);
  assert.deepEqual(findModels(models, { query: "gpt-6" }), []);
  assert.deepEqual(findModels(models, { query: "flash" }), []);
  assert.deepEqual(findModels(models, { query: "deepseek/flash" }), [models[2]]);
});

test("normalized matching ignores only separators; provider filters combine with search", () => {
  assert.equal(findModels(models, { query: "gpt 6 astra", mode: "normalized" }).length, 2);
  assert.equal(findModels(models, { query: "gpt6atra", mode: "normalized" }).length, 0);
  assert.equal(findModels(models, { query: "---", mode: "normalized" }).length, 0);
  assert.deepEqual(findModels(models, { query: "gpt", mode: "contains", provider: "ROUTE-B" }), [models[1]]);
  assert.throws(() => findModels(models, { mode: "typo" as never }), /匹配模式/);
});

test("normalization and contains can combine without changing original IDs", () => {
  const matches = findModels(models, { query: "GPT 6", mode: "normalized-contains" });
  assert.deepEqual(matches.map((model) => model.id), ["route-a/gpt-6-astra", "route-b/gpt_6_astra"]);
  assert.equal(findModels(models, { query: "GPT 6", mode: "contains" }).length, 0);
  assert.equal(findModels(models, { query: "GPT 6", mode: "normalized" }).length, 0);
  assert.equal(findModels(models, { query: "---", mode: "normalized-contains" }).length, 0);
});

test("Pi literal and interpolated credential values work, missing variables fail clearly", () => {
  const previous = process.env.MODEL_PROBE_TEST_SECRET;
  process.env.MODEL_PROBE_TEST_SECRET = "dummy-value";
  try {
    const parsed = parseMagpieConfig({ providers: { magpie: {
      baseUrl: "http://localhost:3425/v1/", apiKey: "$MODEL_PROBE_TEST_SECRET",
      headers: { "X-Token": "$$escaped:$MODEL_PROBE_TEST_SECRET" },
    } } });
    assert.equal(parsed.baseUrl, "http://localhost:3425/v1");
    assert.equal(parsed.headers.authorization, "Bearer dummy-value");
    assert.equal(parsed.headers["x-token"], "$escaped:dummy-value");
    assert.throws(() => parseMagpieConfig({ providers: { magpie: { baseUrl: "http://localhost", apiKey: "$MODEL_PROBE_TEST_MISSING_9843" } } }), /环境变量未设置/);
  } finally {
    if (previous === undefined) delete process.env.MODEL_PROBE_TEST_SECRET;
    else process.env.MODEL_PROBE_TEST_SECRET = previous;
  }
});

test("invalid config fails without disclosing credential-bearing input", () => {
  assert.throws(() => parseMagpieConfig({}), /没有找到/);
  assert.throws(() => parseMagpieConfig({ providers: { magpie: { baseUrl: "http://user:private@host/v1" } } }), (error: Error) => !error.message.includes("private"));
  assert.throws(() => parseMagpieConfig({ providers: { magpie: { baseUrl: "http://localhost", apiKey: "!anything" } } }), /命令型/);
});

test("catalog retains original IDs and separates routing prefix from upstream owner", async () => {
  const fetcher: Fetcher = async (url, init) => {
    assert.equal(url, "http://mock/v1/models");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-secret");
    return Response.json({ data: [{ id: "auto/vendor/model", owned_by: "vendor" }, { id: "auto/vendor/model" }, { wrong: true }] });
  };
  assert.deepEqual(await loadModels(config, fetcher), [{ id: "auto/vendor/model", name: "", owner: "vendor", provider: "auto" }]);
  await assert.rejects(loadModels(config, async () => Response.json(null)), /响应格式无效/);
});

test("probe sends exactly one bounded Pi streaming request with the unchanged ID", async () => {
  let calls = 0;
  const result = await probeModel(config, "vendor/nested/id", 1000, async (url, init) => {
    calls++;
    assert.equal(url, "http://mock/v1/chat/completions");
    assert.equal(init.method, "POST");
    const body = JSON.parse(String(init.body));
    assert.equal(body.model, "vendor/nested/id");
    assert.equal(body.max_completion_tokens, 32);
    assert.equal(body.stream, true);
    assert.match(new Headers(init.headers).get("user-agent")!, /^pi\/1\.10\.0 /);
    return success();
  });
  assert.equal(calls, 1);
  assert.equal(result.status, "ok");
  assert.ok(result.elapsedMs >= 0);
  assert.equal(JSON.stringify(result).includes("test-secret"), false);
});

test("HTTP success with missing choices, empty content or invalid JSON is not called available", async () => {
  assert.equal((await probeModel(config, "id", 1000, async () => Response.json({ choices: [] }))).status, "invalid_response");
  assert.equal((await probeModel(config, "id", 1000, async () => success(""))).status, "empty");
  assert.equal((await probeModel(config, "id", 1000, async () => new Response("not-json"))).status, "invalid_response");
});

test("HTTP and network failures do not leak upstream bodies or exception messages", async () => {
  const http = await probeModel(config, "id", 1000, async () => new Response("test-secret", { status: 429 }));
  const network = await probeModel(config, "id", 1000, async () => { throw new Error("test-secret"); });
  assert.equal(http.status, "http_error");
  assert.equal(http.httpStatus, 429);
  assert.equal(network.status, "network_error");
  assert.equal(JSON.stringify([http, network]).includes("test-secret"), false);
});

test("deadline aborts waiting requests and is reported as a timeout", async () => {
  const fetcher: Fetcher = (_url, init) => new Promise((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  });
  const result = await probeModel(config, "slow", 100, fetcher);
  assert.equal(result.status, "timeout");
});

test("batch limits concurrency, deduplicates IDs and preserves requested result order", async () => {
  let active = 0, maximum = 0;
  const finished: string[] = [];
  const fetcher: Fetcher = async (_url, init) => {
    active++; maximum = Math.max(active, maximum);
    const model = JSON.parse(String(init.body)).model;
    await new Promise((resolve) => setTimeout(resolve, model === "one" ? 30 : 5));
    active--; return success();
  };
  const results = await probeMany(config, ["one", "two", "three", "two"], { concurrency: 2, timeoutMs: 1000 }, fetcher, (item) => finished.push(item.modelId));
  assert.equal(maximum, 2);
  assert.deepEqual(results.map((r) => r.modelId), ["one", "two", "three"]);
  assert.equal(finished[0], "two");
  await assert.rejects(probeMany(config, ["one"], { concurrency: NaN, timeoutMs: 1000 }, fetcher), /并发/);
});
