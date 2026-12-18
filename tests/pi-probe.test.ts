import assert from "node:assert/strict";
import test from "node:test";
import { parseMagpieConfig, resolveProbeModel } from "../src/config.ts";
import { probeMany, probeModel, type Fetcher } from "../src/core.ts";
import { anthropicBody, completion, completionBody, responsesBody, sse } from "./fixtures/pi-streams.ts";

function config(provider: Record<string, unknown> = {}) {
  return parseMagpieConfig({ providers: { magpie: { baseUrl: "http://mock/v1", apiKey: "offline-secret", ...provider } } });
}
const protocols = [
  { api: "openai-completions", path: "/chat/completions", body: completionBody },
  { api: "openai-responses", path: "/responses", body: responsesBody },
  { api: "anthropic-messages", path: "/messages", body: anthropicBody },
] as const;

test("each Pi protocol uses its endpoint, streaming payload, auth and client identity", async () => {
  for (const protocol of protocols) {
    const requests: { url: string; init: RequestInit }[] = [];
    const baseUrl = protocol.api === "anthropic-messages" ? "http://mock" : "http://mock/v1";
    const result = await probeModel(config({ api: protocol.api, baseUrl }), "route/model", 2000, async (url, init) => {
      requests.push({ url, init });
      return new Response(protocol.body(), { headers: { "content-type": "text/event-stream" } });
    });
    assert.equal(result.status, "ok", protocol.api);
    assert.equal(result.httpStatus, 200);
    assert.equal(requests.length, 1);
    const { url, init } = requests[0];
    assert.equal(new URL(url).pathname, "/v1" + protocol.path);
    assert.equal(init.redirect, "error");
    assert.equal(init.method, "POST");
    const headers = new Headers(init.headers);
    assert.match(headers.get("user-agent")!, /^pi\/1\.10\.0 \(.*node\/.*\)$/);
    assert.equal(headers.get("content-type"), "application/json");
    const body = JSON.parse(String(init.body));
    assert.equal(body.model, "route/model");
    assert.equal(body.stream, true);
    assert.equal(body.max_tokens ?? body.max_completion_tokens ?? body.max_output_tokens, 32);
    assert.match(JSON.stringify(body.input ?? body.messages), /Reply with OK\./);
    if (protocol.api === "anthropic-messages") {
      assert.equal(headers.get("x-api-key"), "offline-secret");
      assert.equal(headers.get("anthropic-version"), "2023-06-01");
      assert.equal(headers.has("authorization"), false);
    } else {
      assert.equal(headers.get("authorization"), "Bearer offline-secret");
    }
    assert.equal(JSON.stringify(result).includes("offline-secret"), false);
  }
});

test("sampling parameters cannot switch the selected model, disable streaming or expand the output budget", async () => {
  const settings = config({ models: [{ id: "route/model", samplingParams: { model: "other", stream: false, max_completion_tokens: 10000 } }] });
  let body: Record<string, unknown> = {};
  const result = await probeModel(settings, "route/model", 2000, async (_url, init) => {
    body = JSON.parse(String(init.body));
    return completion();
  });
  assert.equal(result.status, "ok");
  assert.equal(body.model, "route/model");
  assert.equal(body.stream, true);
  assert.equal(body.max_completion_tokens, 32);
});

test("model-specific APIs and URLs take precedence without changing route IDs", async () => {
  const settings = config({ models: [
    { id: "a/responses", api: "openai-responses" },
    { id: "b/claude", api: "anthropic-messages", baseUrl: "http://mock/anthropic", reasoning: true, compat: { forceAdaptiveThinking: true } },
  ] });
  const paths: string[] = [];
  const results = await probeMany(settings, ["a/responses", "b/claude", "c/discovered"], { concurrency: 2, timeoutMs: 2000 }, async (url, init) => {
    const path = new URL(url).pathname;
    const id = JSON.parse(String(init.body)).model;
    paths.push(id + " " + path);
    const body = path.endsWith("/responses") ? responsesBody() : path.endsWith("/messages") ? anthropicBody() : completionBody();
    return new Response(body, { headers: { "content-type": "text/event-stream" } });
  });
  assert.deepEqual(results.map((result) => result.status), ["ok", "ok", "ok"]);
  assert.deepEqual(paths.sort(), ["a/responses /v1/responses", "b/claude /anthropic/v1/messages", "c/discovered /v1/chat/completions"]);
});

test("Pi configuration merges provider, model and overrides with case-insensitive headers", async () => {
  const settings = config({
    headers: { "User-Agent": "provider-agent", "X-Scope": "provider" },
    compat: { supportsUsageInStreaming: false, maxTokensField: "max_tokens", sendSessionAffinityHeaders: true, openRouterRouting: { only: ["first"], allow_fallbacks: false } },
    models: [{ id: "route/model", headers: { "user-agent": "model-agent" }, compat: { supportsStore: false, openRouterRouting: { only: ["second"] } }, samplingParams: { temperature: 0.4, top_p: 0.9 }, samplingParamsByThinkingLevel: { off: { top_k: 10 } } }],
    modelOverrides: { "route/model": { headers: { "USER-AGENT": "override-agent", "X-Scope": "override" }, maxTokens: 16, compat: { supportsFinishReason: false }, samplingParams: { top_p: 0.8 }, samplingParamsByThinkingLevel: { off: { seed: 7 } } } },
  });
  const resolved = resolveProbeModel(settings, "route/model");
  assert.deepEqual(resolved.compat, { supportsUsageInStreaming: false, maxTokensField: "max_tokens", sendSessionAffinityHeaders: true, supportsStore: false, supportsFinishReason: false, openRouterRouting: { only: ["second"], allow_fallbacks: false } });
  let headers = new Headers();
  let body: Record<string, unknown> = {};
  const result = await probeModel(settings, "route/model", 2000, async (_url, init) => {
    headers = new Headers(init.headers); body = JSON.parse(String(init.body));
    return completion("OK", null);
  });
  assert.equal(result.status, "ok");
  assert.equal(headers.get("user-agent"), "model-agent");
  assert.equal(headers.get("x-scope"), "override");
  assert.ok(headers.get("x-session-affinity"));
  assert.equal(body.max_tokens, 16);
  assert.equal(body.max_completion_tokens, undefined);
  assert.equal(body.stream_options, undefined);
  assert.equal(body.store, undefined);
  assert.equal(body.temperature, 0.4);
  assert.equal(body.top_p, 0.8);
  assert.equal(body.top_k, 10);
  assert.equal(body.seed, 7);
});

test("authHeader follows Pi semantics and model headers can override explicit bearer auth", async () => {
  for (const authHeader of [false, true]) {
    let headers = new Headers();
    await probeModel(config({ api: "anthropic-messages", authHeader }), "route/model", 2000, async (_url, init) => {
      headers = new Headers(init.headers);
      return new Response(anthropicBody(), { headers: { "content-type": "text/event-stream" } });
    });
    assert.equal(headers.get("x-api-key"), "offline-secret");
    assert.equal(headers.get("authorization"), authHeader ? "Bearer offline-secret" : null);
  }
  const settings = config({ authHeader: true, headers: { Authorization: "provider-override" }, models: [{ id: "id", headers: { Authorization: "model-override" } }] });
  assert.equal(resolveProbeModel(settings, "unlisted").headers?.authorization, "Bearer offline-secret");
  assert.equal(resolveProbeModel(settings, "id").headers?.authorization, "model-override");
});

test("every API disables retries for HTTP errors and hides the upstream response", async () => {
  for (const { api } of protocols) {
    for (const status of [401, 429, 500]) {
      let calls = 0;
      const result = await probeModel(config({ api }), "id", 2000, async () => {
        calls++;
        return Response.json({ error: { message: "offline-secret" } }, { status, headers: { "retry-after": "1" } });
      });
      assert.equal(calls, 1, api + " " + status);
      assert.equal(result.status, "http_error");
      assert.equal(result.detail, "HTTP " + status);
      assert.equal(result.httpStatus, status);
      assert.equal(JSON.stringify(result).includes("offline-secret"), false);
    }
  }
});

test("truncated or failed streams are not successful even after receiving text", async () => {
  const bodies = [
    completionBody("OK", null),
    responsesBody().split("event: response.completed")[0],
    anthropicBody().split("event: message_stop")[0],
  ];
  for (const [index, { api }] of protocols.entries()) {
    const result = await probeModel(config({ api }), "id", 2000, async () => new Response(bodies[index], { headers: { "content-type": "text/event-stream" } }));
    assert.equal(result.status, "invalid_response", api);
    assert.equal(result.httpStatus, 200);
    const empty = await probeModel(config({ api }), "id", 2000, async () => new Response(protocols[index].body(""), { headers: { "content-type": "text/event-stream" } }));
    assert.equal(empty.status, "empty", api);
  }
  const error = await probeModel(config(), "id", 2000, async () => new Response(sse([{ error: { message: "offline-secret" } }]), { headers: { "content-type": "text/event-stream" } }));
  assert.equal(error.status, "invalid_response");
  assert.equal(JSON.stringify(error).includes("offline-secret"), false);
  assert.equal((await probeModel(config(), "id", 2000, async () => completion("thinking", "length", "reasoning_content"))).status, "ok");
});

test("a deadline also cancels a stalled streaming body for every API", async () => {
  for (const { api } of protocols) {
    let aborted = false;
    const fetcher: Fetcher = async (_url, init) => new Response(new ReadableStream({
      start(controller) {
        init.signal!.addEventListener("abort", () => { aborted = true; controller.error(new Error("aborted")); }, { once: true });
      },
    }), { headers: { "content-type": "text/event-stream" } });
    const result = await probeModel(config({ api }), "id", 100, fetcher);
    assert.equal(result.status, "timeout", api);
    assert.equal(aborted, true, api);
    assert.equal(result.httpStatus, 200);
  }
});

test("invalid model configuration fails before any request without echoing input", () => {
  for (const provider of [
    { models: [{ id: "id", api: "invalid-api-private-secret" }] },
    { models: [{ id: "id", baseUrl: "https://user:private-secret@example.com" }] },
    { models: [{ id: "id", maxTokens: -1 }] },
    { models: [{ id: "id", compat: "private-secret" }] },
    { modelOverrides: { id: { headers: { "user-agent": 123 } } } },
  ]) assert.throws(() => config(provider), (error: Error) => !error.message.includes("private-secret"));
});
