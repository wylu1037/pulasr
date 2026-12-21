import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { loadDetector } from "lmfpd-sdk";
import { fingerprintNumbers, writeFingerprintCache } from "./fixtures/fingerprint-data.ts";

async function cachedDetector(t: { after: (fn: () => Promise<void>) => void }) {
  await mkdir("tmp", { recursive: true });
  const directory = await mkdtemp("tmp/fingerprint-test-");
  t.after(() => rm(directory, { recursive: true, force: true }));
  const cache = join(directory, "data.bin");
  await writeFingerprintCache(cache);
  return () => loadDetector({ cache });
}
import { parseMagpieConfig } from "../src/config.ts";
import { fingerprintConfig, summarizeFingerprint, runFingerprint } from "../src/fingerprint.ts";
import { completionBody, responsesBody, anthropicBody } from "./fixtures/pi-streams.ts";

test("fingerprinting preserves routed IDs and resolves each protocol, endpoint and credential", () => {
  const id = "relay/model'; $(echo unsafe)";
  for (const [api, cliApi] of [["openai-completions", "chat_completions"], ["openai-responses", "responses"], ["anthropic-messages", "messages"]]) {
    const config = parseMagpieConfig({ providers: { magpie: {
      baseUrl: "https://gateway.example/v1", apiKey: "offline-secret",
      models: [{ id, api, baseUrl: "https://model.example/v1" }],
    } } });
    const command = fingerprintConfig(config, id);
    assert.equal(command.model, id);
    assert.equal(command.baseUrl, "https://model.example/v1");
    assert.equal(command.apiKey, "offline-secret");
    assert.equal(command.api, cliApi);
    assert.equal(command.count, 3);
    assert.equal(command.parallel, 3);
    assert.equal(command.timeout, 120);
  }
  const overridden = parseMagpieConfig({ providers: { magpie: {
    baseUrl: "https://gateway.example/v1", apiKey: "provider-secret",
    models: [{ id: "relay/model", headers: { Authorization: "Bearer model-secret" } }],
  } } });
  assert.equal(fingerprintConfig(overridden, "relay/model").apiKey, "model-secret");
});

test("unsupported headers and invalid model IDs are rejected before sampling", () => {
  for (const headers of [{ "x-client": "private-value" }, { authorization: "Basic private-value" }] as Record<string, string>[]) {
    assert.throws(() => fingerprintConfig({ baseUrl: "http://mock/v1", headers }, "relay/model"), /自定义请求头/);
  }
  const config = { baseUrl: "http://mock/v1", headers: { authorization: "Bearer offline-secret" } };
  for (const id of ["a/model,b/model", " a/model", "a/model\n"]) {
    assert.throws(() => fingerprintConfig(config, id), /模型 ID 格式/);
  }
  assert.throws(() => fingerprintConfig({ ...config, headers: {} }, "a/model"), /API 密钥/);
});

test("fingerprint summaries exclude raw outputs and only present calibrated probabilities", () => {
  const analysis = {
    raw_text: "private output", apiKey: "secret",
    used_outputs: 3, probability_status: "reference_calibrated", results: Array.from({ length: 8 }, (_, i) => ({
      model: "candidate-" + i, display_name: "Candidate " + i, probability: 0.1,
    })),
  };
  const summary = summarizeFingerprint(analysis, "a/model", 15);
  assert.equal(summary.candidates.length, 5);
  assert.equal(summary.candidates[0].probability, 0.1);
  assert.equal(JSON.stringify(summary).includes("secret"), false);
  assert.equal(JSON.stringify(summary).includes("private output"), false);
  analysis.probability_status = "unavailable";
  analysis.used_outputs = 2;
  assert.equal(summarizeFingerprint(analysis, "a/model", 15).candidates[0].probability, null);
  for (const raw of [null, {}, { ...analysis, used_outputs: 0 }]) {
    assert.throws(() => summarizeFingerprint(raw, "a/model", 15), /指纹检查失败/);
  }
});

test("SDK runs against offline servers across all supported protocols", { timeout: 30_000 }, async (t) => {
  const load = await cachedDetector(t);
  const numbers = fingerprintNumbers();
  for (const [api, endpoint, stream] of [
    ["openai-completions", "/chat/completions", completionBody],
    ["openai-responses", "/responses", responsesBody],
    ["anthropic-messages", "/messages", anthropicBody],
  ] as const) {
    const calls: { url: string; model: string; credential: string | string[] | undefined }[] = [];
    const server = createServer(async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      calls.push({ url: request.url!, model: body.model, credential: request.headers[api === "anthropic-messages" ? "x-api-key" : "authorization"] });
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(stream(numbers));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const config = parseMagpieConfig({ providers: { magpie: { baseUrl: "http://127.0.0.1:" + address.port + "/v1", apiKey: "offline-secret", api } } });
    try {
      const result = await runFingerprint(config, "relay/model", AbortSignal.timeout(8_000), load);
      assert.equal(result.modelId, "relay/model");
      assert.equal(result.samples, 3);
      assert.equal(result.candidates.length, 5);
      assert.equal(calls.length, 3);
      for (const call of calls) assert.deepEqual(call, { url: "/v1" + endpoint, model: "relay/model", credential: api === "anthropic-messages" ? "offline-secret" : "Bearer offline-secret" });
    } finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); }
  }
});

test("SDK failures and cancellation never expose credentials or upstream output", { timeout: 10_000 }, async (t) => {
  const load = await cachedDetector(t);
  let calls = 0;
  let unscorable = false;
  const server = createServer((_request, response) => {
    calls++;
    if (unscorable) {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(completionBody(Array.from({ length: 340 }, (_, i) => i + 1).join(", ")));
      return;
    }
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: "offline-secret private-upstream-body" } }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const config = { baseUrl: "http://127.0.0.1:" + address.port + "/v1", headers: { authorization: "Bearer offline-secret" } };
  try {
    await assert.rejects(runFingerprint(config, "a/model", undefined, load), (error: Error) => {
      assert.match(error.message, /指纹检查失败/);
      assert.doesNotMatch(error.message, /offline-secret|private-upstream-body/);
      return true;
    });
    assert.equal(calls, 3);
    await assert.rejects(runFingerprint(config, "a/model", AbortSignal.abort(), load), /已取消/);
    assert.equal(calls, 3);
    unscorable = true;
    const result = await runFingerprint(config, "a/model", undefined, load);
    assert.equal(result.samples, 3);
    assert.deepEqual(result.candidates, []);
    assert.equal(calls, 6);
  } finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); }
});

test("cancelling an active SDK check aborts its requests without retries", { timeout: 5_000 }, async (t) => {
  const load = await cachedDetector(t);
  let calls = 0;
  let ready!: () => void;
  const waiting = new Promise<void>((resolve) => { ready = resolve; });
  const server = createServer((request, response) => {
    request.resume();
    calls++;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.flushHeaders();
    if (calls === 3) ready();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const controller = new AbortController();
  try {
    const running = runFingerprint({ baseUrl: "http://127.0.0.1:" + address.port + "/v1", headers: { authorization: "Bearer offline-secret" } },
      "a/model", controller.signal, load);
    const rejected = assert.rejects(running, /已取消/);
    await waiting;
    controller.abort();
    await rejected;
    assert.equal(calls, 3);
  } finally {
    controller.abort();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
