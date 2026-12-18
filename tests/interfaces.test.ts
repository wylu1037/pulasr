import assert from "node:assert/strict";
import test from "node:test";
import { createServer, request as httpRequest, type Server } from "node:http";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { loadModels } from "../src/core.ts";
import { createWebServer } from "../src/web.ts";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  return "http://127.0.0.1:" + address.port;
}
async function stop(server: Server): Promise<void> {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

test("CLI and Web agree on matching and probing against an offline local gateway", async () => {
  const requests: { model: string }[] = [];
  const gateway = createServer((request, response) => {
    if (request.url === "/v1/models") {
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ data: [{ id: "alpha/test-model", owned_by: "alpha" }, { id: "beta/other-model" }] }));
      return;
    }
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      requests.push(JSON.parse(body));
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ choices: [{ message: { content: "OK" } }] }));
    });
  });
  const gatewayUrl = await listen(gateway);
  const config = { baseUrl: gatewayUrl + "/v1", headers: { authorization: "Bearer offline-dummy" } };
  await mkdir(join(root, "tmp"), { recursive: true });
  const directory = await mkdtemp(join(root, "tmp", "web-fixture-"));
  await mkdir(join(directory, "assets"));
  await writeFile(join(directory, "index.html"), '<!doctype html><h1>模型搜索与探测</h1><script src="/assets/app.js"></script>');
  await writeFile(join(directory, "assets", "app.js"), 'document.title = "offline fixture";');
  const web = createWebServer(config, await loadModels(config), fetch, directory);
  const webUrl = await listen(web);
  const configPath = join(directory, "offline-config.json");
  await writeFile(configPath, JSON.stringify({ providers: { magpie: { baseUrl: config.baseUrl, apiKey: "offline-dummy" } } }));
  try {
    const cli = await exec(process.execPath, ["src/cli.ts", "models", "--search", "test-model", "--json", "--config", configPath], { cwd: root });
    const response = await fetch(webUrl + "/api/models?q=test-model");
    const body = await response.json();
    assert.deepEqual(JSON.parse(cli.stdout), body.models);
    assert.deepEqual(await (await fetch(webUrl + "/api/providers")).json(), { providers: [] });
    assert.equal(requests.length, 0, "browsing and searching must not send inference requests");
    const probe = await exec(process.execPath, ["src/cli.ts", "probe", "alpha/test-model", "--json", "--config", configPath], { cwd: root });
    const webProbe = await fetch(webUrl + "/api/probe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelIds: ["alpha/test-model"] }) });
    const item = JSON.parse((await webProbe.text()).trim());
    assert.equal(item.status, "ok");
    assert.equal(item.status, JSON.parse(probe.stdout)[0].status);
    assert.equal(item.modelId, "alpha/test-model");
    assert.equal(requests.length, 2);
    assert.ok(requests.every((r) => r.model === "alpha/test-model"));
    const page = await fetch(webUrl);
    assert.equal(page.status, 200);
    assert.ok(page.headers.get("content-security-policy")?.includes("script-src 'self'"));
    const html = await page.text();
    assert.equal(html.includes("offline-dummy"), false);
    assert.ok(html.includes("模型搜索与探测"));
    const script = await fetch(webUrl + "/assets/app.js");
    assert.equal(script.status, 200);
    assert.match(script.headers.get("content-type") ?? "", /javascript/);
    assert.match(await script.text(), /offline fixture/);
    for (const path of ["/api/missing", "/assets/missing.js", "/offline-config.json", "/src/config.ts", "/assets/%2e%2e%2foffline-config.json"]) {
      const missing = await fetch(webUrl + path);
      assert.equal(missing.status, 404, path);
      assert.equal((await missing.text()).includes("offline-dummy"), false);
    }
    for (const host of ["evil.example", "127.0.0.1:1"]) {
      const status = await new Promise<number | undefined>((resolve, reject) => {
        const request = httpRequest(webUrl + "/api/models", { headers: { host } }, (response) => {
          response.resume();
          resolve(response.statusCode);
        });
        request.on("error", reject);
        request.end();
      });
      assert.equal(status, 403);
    }
    const invalid = await fetch(webUrl + "/api/probe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelIds: ["not-in-catalog"] }) });
    assert.equal(invalid.status, 400);
    const foreign = await fetch(webUrl + "/api/probe", { method: "POST", headers: { origin: "https://example.com", "content-type": "application/json" }, body: JSON.stringify({ modelIds: ["alpha/test-model"] }) });
    assert.equal(foreign.status, 403);
    assert.equal(requests.length, 2, "invalid or foreign-origin requests must not reach the gateway");
    await assert.rejects(exec(process.execPath, ["src/cli.ts", "probe", "--config", configPath], { cwd: root }));
    assert.equal(requests.length, 2, "missing CLI model argument must not probe all implicitly");
  } finally { await stop(web); await stop(gateway); await rm(directory, { recursive: true, force: true }); }
});

test("production startup explains when frontend assets have not been built", () => {
  assert.throws(() => createWebServer({ baseUrl: "http://mock/v1", headers: {} }, [], fetch, join(root, "tmp", "missing-build")), /pnpm build.*pnpm dev/);
});
