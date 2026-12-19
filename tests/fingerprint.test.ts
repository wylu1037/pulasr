import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { parseMagpieConfig } from "../src/config.ts";
import { fingerprintCommand, parseFingerprintReport, runFingerprint } from "../src/fingerprint.ts";
import { completionBody, responsesBody, anthropicBody } from "./fixtures/pi-streams.ts";

test("fingerprinting preserves routed IDs and resolves each protocol, endpoint and credential", () => {
  const id = "relay/model'; $(echo unsafe)";
  for (const [api, cliApi] of [["openai-completions", "chatcompletion"], ["openai-responses", "responses"], ["anthropic-messages", "message"]]) {
    const config = parseMagpieConfig({ providers: { magpie: {
      baseUrl: "https://gateway.example/v1", apiKey: "offline-secret",
      models: [{ id, api, baseUrl: "https://model.example/v1" }],
    } } });
    const command = fingerprintCommand(config, id);
    assert.equal(command.env.MODEL, id);
    assert.equal(command.env.BASE_URL, "https://model.example/v1");
    assert.equal(command.env.API_KEY, "offline-secret");
    assert.equal(command.args[command.args.indexOf("--api") + 1], cliApi);
    assert.equal(command.args.some((arg) => arg.includes("offline-secret") || arg.includes(id)), false);
    assert.deepEqual(Object.keys(command.env).sort(), ["API_KEY", "BASE_URL", "MODEL", "NO_COLOR", "PATH", "SYSTEMROOT"]);
  }
  const overridden = parseMagpieConfig({ providers: { magpie: {
    baseUrl: "https://gateway.example/v1", apiKey: "provider-secret",
    models: [{ id: "relay/model", headers: { Authorization: "Bearer model-secret" } }],
  } } });
  assert.equal(fingerprintCommand(overridden, "relay/model").env.API_KEY, "model-secret");
});

test("unsupported headers and multi-model CLI syntax are rejected before sampling", () => {
  for (const headers of [{ "x-client": "private-value" }, { authorization: "Basic private-value" }] as Record<string, string>[]) {
    assert.throws(() => fingerprintCommand({ baseUrl: "http://mock/v1", headers }, "relay/model"), /自定义请求头/);
  }
  const config = { baseUrl: "http://mock/v1", headers: { authorization: "Bearer offline-secret" } };
  for (const id of ["a/model,b/model", " a/model", "a/model\n"]) {
    assert.throws(() => fingerprintCommand(config, id), /模型 ID 格式/);
  }
  assert.throws(() => fingerprintCommand({ ...config, headers: {} }, "a/model"), /API 密钥/);
});

test("fingerprint summaries exclude raw outputs and only present calibrated probabilities", () => {
  const report = {
    schema: "fpd-detection-v1", cancelled: false, request: { model: "a/model", apiKey: "secret" },
    outputs: [{ text: "private output" }],
    analysis: { used_outputs: 3, probability_status: "reference_calibrated", results: Array.from({ length: 8 }, (_, i) => ({
      model: "candidate-" + i, display_name: "Candidate " + i, probability: 0.1,
    })) },
  };
  const summary = parseFingerprintReport(JSON.stringify(report), "a/model", 15);
  assert.equal(summary.candidates.length, 5);
  assert.equal(summary.candidates[0].probability, 0.1);
  assert.equal(JSON.stringify(summary).includes("secret"), false);
  assert.equal(JSON.stringify(summary).includes("private output"), false);
  report.analysis.probability_status = "unavailable";
  report.analysis.used_outputs = 2;
  assert.equal(parseFingerprintReport(JSON.stringify(report), "a/model", 15).candidates[0].probability, null);
  assert.throws(() => parseFingerprintReport(JSON.stringify(report), "wrong/model", 15), /不匹配/);
  for (const raw of ["not JSON", "{}", JSON.stringify({ ...report, cancelled: true })]) {
    assert.throws(() => parseFingerprintReport(raw, "a/model", 15), /未返回有效结果/);
  }
});

test("installed lmfpd runs against offline servers across all supported protocols", { timeout: 30_000 }, async () => {
  let seed = 17;
  const numbers = Array.from({ length: 340 }, (_, index) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    // Alternate distant ranges to exercise the detector's model-like sample path.
    return (index % 2 ? 200 : 1) + seed % 120;
  }).join(", ");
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
      const result = await runFingerprint(config, "relay/model", AbortSignal.timeout(8_000));
      assert.equal(result.modelId, "relay/model");
      assert.equal(result.samples, 3);
      assert.equal(result.candidates.length, 5);
      assert.equal(calls.length, 3);
      for (const call of calls) assert.deepEqual(call, { url: "/v1" + endpoint, model: "relay/model", credential: api === "anthropic-messages" ? "offline-secret" : "Bearer offline-secret" });
    } finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); }
  }
});

test("CLI failures and cancellation never expose credentials or upstream output", { timeout: 10_000 }, async () => {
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
    await assert.rejects(runFingerprint(config, "a/model"), (error: Error) => {
      assert.match(error.message, /指纹检查失败/);
      assert.doesNotMatch(error.message, /offline-secret|private-upstream-body/);
      return true;
    });
    assert.equal(calls, 3);
    await assert.rejects(runFingerprint(config, "a/model", AbortSignal.abort()), /已取消/);
    assert.equal(calls, 3);
    unscorable = true;
    const result = await runFingerprint(config, "a/model");
    assert.equal(result.samples, 3);
    assert.deepEqual(result.candidates, []);
    assert.equal(calls, 6);
  } finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); }
});
