import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, utimes } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import test from "node:test";
import { loadDetector } from "lmfpd-sdk";
import { runFingerprint } from "../src/fingerprint.ts";
import { fingerprintData, fingerprintNumbers } from "./fixtures/fingerprint-data.ts";

const config = { baseUrl: "http://unused/v1", headers: { authorization: "Bearer offline-secret" } };

async function until(check: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("Background cache update did not complete");
}

test("SDK downloads on first load, reuses cache and activates background updates on the next load", async (t) => {
  await mkdir("tmp", { recursive: true });
  const directory = await mkdtemp("tmp/fingerprint-data-");
  t.after(() => rm(directory, { recursive: true, force: true }));
  const cache = join(directory, "data.bin");
  let fixture = fingerprintData();
  let unavailable = false;
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(request.url!);
    assert.equal(request.headers.authorization, undefined);
    assert.equal(request.headers["x-api-key"], undefined);
    if (unavailable) { response.writeHead(503); response.end(); return; }
    if (request.url === "/bundle.json") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify(fixture.bundle));
    } else { response.end(fixture.chunk); }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const load = () => loadDetector({ source: "http://127.0.0.1:" + address.port + "/", cache });
  const first = await load();
  assert.equal(first.builtAt, "offline-v1");
  const result = first.analyze(Array.from({ length: 3 }, () => ({ text: fingerprintNumbers(), expected_count: 300 })));
  assert.equal(result.used_outputs, 3);
  assert.equal(result.results.length, 5);
  assert.equal(result.probability_status, "reference_calibrated");
  assert.deepEqual(requests, ["/bundle.json", "/chunks/offline-v1.zst"]);
  await load();
  assert.equal(requests.length, 2, "fresh cache must not access the network");
  fixture = fingerprintData("offline-v2");
  await utimes(cache, new Date(0), new Date(0));
  assert.equal((await load()).builtAt, "offline-v1");
  await until(async () => {
    const bytes = await readFile(cache);
    return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE(0)).toString()).built_at === "offline-v2";
  });
  assert.equal((await load()).builtAt, "offline-v2");
  assert.deepEqual(requests.slice(2), ["/bundle.json", "/chunks/offline-v2.zst"]);
  unavailable = true;
  await utimes(cache, new Date(0), new Date(0));
  assert.equal((await load()).builtAt, "offline-v2", "failed refresh must retain usable data");
  await until(async () => requests.length === 5);
  await assert.rejects(runFingerprint(config, "a/model", undefined,
    () => loadDetector({ source: "http://127.0.0.1:" + address.port + "/", cache: join(directory, "missing.bin") })), /参考数据加载失败/);
});

test("data-load errors are sanitized and a cancelled load cannot start model sampling", async () => {
  await assert.rejects(runFingerprint(config, "a/model", undefined, async () => {
    throw new Error("offline-secret internal-cache-path");
  }), (error: Error) => {
    assert.match(error.message, /参考数据加载失败/);
    assert.doesNotMatch(error.message, /offline-secret|internal-cache-path/);
    return true;
  });
  let resolve!: (value: { detect: () => Promise<never> }) => void;
  let sampled = false;
  const loading = new Promise<{ detect: () => Promise<never> }>((done) => { resolve = done; });
  const controller = new AbortController();
  const running = runFingerprint(config, "a/model", controller.signal, () => loading);
  controller.abort();
  await assert.rejects(running, /已取消/);
  resolve({ detect: async () => { sampled = true; throw new Error("Must not sample"); } });
  await new Promise((done) => setImmediate(done));
  assert.equal(sampled, false);
});

test("the three-minute deadline covers both data loading and an active detection", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const loading = runFingerprint(config, "a/model", undefined, () => new Promise(() => {}));
  const loadingCheck = assert.rejects(loading, /超过 3 分钟/);
  t.mock.timers.tick(180_000);
  await loadingCheck;
  let detectionSignal: AbortSignal | undefined;
  const detecting = runFingerprint(config, "a/model", undefined, async () => ({
    detect: async (_config, options) => {
      detectionSignal = options?.signal;
      return new Promise((_resolve, reject) => detectionSignal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true }));
    },
  }));
  await Promise.resolve();
  const detectingCheck = assert.rejects(detecting, /超过 3 分钟/);
  t.mock.timers.tick(180_000);
  await detectingCheck;
  assert.equal(detectionSignal?.aborted, true);
});

test("each fingerprint check reloads the SDK cache instead of pinning the first detector", async () => {
  let loads = 0;
  const load = async () => {
    loads++;
    throw new Error("offline load failure");
  };
  for (let i = 0; i < 2; i++) await assert.rejects(runFingerprint(config, "a/model", undefined, load), /参考数据/);
  assert.equal(loads, 2);
});
