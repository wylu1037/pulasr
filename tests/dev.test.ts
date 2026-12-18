import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import app from "../src/dev.ts";

test("integrated dev API retries failed initialization and shares a single catalog load", async () => {
  const root = fileURLToPath(new URL("../tmp/", import.meta.url));
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(join(root, "dev-config-"));
  const configPath = join(directory, "models.json");
  const previous = process.env.PULSAR_CONFIG;
  process.env.PULSAR_CONFIG = configPath;
  let catalogRequests = 0;
  let inferenceRequests = 0;
  const gateway = createServer((request, response) => {
    response.setHeader("content-type", "application/json");
    if (request.url === "/v1/models") {
      catalogRequests++;
      response.end(JSON.stringify({ data: [{ id: "local/test" }] }));
    } else {
      inferenceRequests++;
      response.writeHead(500).end("{}");
    }
  });
  await new Promise<void>((resolve) => gateway.listen(0, "127.0.0.1", resolve));
  const address = gateway.address();
  assert.ok(address && typeof address !== "string");
  const url = "http://127.0.0.1:5173/api/models";
  const headers = { host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173" };
  try {
    const foreign = await app.request(url, { headers: { ...headers, origin: "https://foreign.example" } });
    assert.equal(foreign.status, 403);
    const failed = await app.request(url, { headers });
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), { error: "初始化失败；请检查 Pi 配置和 Magpie 连接后刷新页面" });
    await writeFile(configPath, JSON.stringify({ providers: { magpie: { baseUrl: "http://127.0.0.1:" + address.port + "/v1", apiKey: "offline-dev-secret" } } }));
    const responses = await Promise.all([app.request(url, { headers }), app.request(url, { headers })]);
    for (const response of responses) {
      assert.equal(response.status, 200);
      const body = await response.text();
      assert.equal(JSON.parse(body).models[0].id, "local/test");
      assert.equal(body.includes("offline-dev-secret"), false);
    }
    assert.equal(catalogRequests, 1);
    assert.equal(inferenceRequests, 0);
  } finally {
    if (previous === undefined) delete process.env.PULSAR_CONFIG;
    else process.env.PULSAR_CONFIG = previous;
    gateway.closeAllConnections();
    await new Promise<void>((resolve) => gateway.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});
