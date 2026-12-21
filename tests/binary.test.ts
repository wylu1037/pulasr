import assert from "node:assert/strict";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { anthropicBody, completionBody, responsesBody } from "./fixtures/pi-streams.ts";
import { writeFingerprintCache } from "./fixtures/fingerprint-data.ts";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const artifact = join(root, "dist", process.platform === "win32" ? "pulsar.exe" : "pulsar");

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return address.port;
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const closed = once(child, "close");
  child.kill("SIGTERM");
  await closed;
}

async function start(binary: string, args: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const child = spawn(binary, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Web startup timed out")), 10_000);
      let output = "";
      child.stdout.on("data", (data) => {
        output += data;
        if (output.includes("Press Ctrl+C to stop.")) {
          clearTimeout(timer);
          try {
            assert.match(output, /🚀 Pulsar is ready/);
            assert.match(output, /🌐 Local: http:\/\/127\.0\.0\.1:/);
            assert.doesNotMatch(output, /\p{Script=Han}/u);
            resolve();
          } catch (error) { reject(error); }
        }
      });
      child.stderr.on("data", (data) => { output += data; });
      child.once("error", (error) => { clearTimeout(timer); reject(error); });
      child.once("exit", () => { clearTimeout(timer); reject(new Error(output)); });
    });
    return child;
  } catch (error) { await stop(child); throw error; }
}

test("standalone binary serves embedded assets, probes and fingerprints without Node or the checkout", {
  skip: !existsSync(artifact) && "Run pnpm run build:binary first", timeout: 45_000,
}, async () => {
  await mkdir(join(root, "tmp"), { recursive: true });
  const directory = await mkdtemp(join(root, "tmp/standalone-"));
  const binary = join(directory, process.platform === "win32" ? "pulsar.exe" : "pulsar");
  const children: ChildProcess[] = [];
  let seed = 17;
  const numbers = Array.from({ length: 340 }, (_, index) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (index % 2 ? 200 : 1) + seed % 120;
  }).join(", ");
  const models = ["alpha/completion", "beta/responses", "gamma/anthropic"];
  const requests: { model: string; userAgent: string | undefined }[] = [];
  let fingerprint = false;
  let rejectRequests = false;
  const gateway = createServer(async (request, response) => {
    if (request.url === "/v1/models") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: models.map((id) => ({ id })) }));
      return;
    }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    requests.push({ model: body.model, userAgent: request.headers["user-agent"] });
    if (rejectRequests) {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "offline-secret private-upstream-body" } }));
      return;
    }
    const content = fingerprint ? numbers : "OK";
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(request.url?.startsWith("/v1/responses") ? responsesBody(content)
      : request.url?.includes("/messages") ? anthropicBody(content) : completionBody(content));
  });
  try {
    const gatewayPort = await listen(gateway);
    await copyFile(artifact, binary);
    await chmod(binary, 0o755);
    const config = join(directory, "models.json");
    await writeFile(config, JSON.stringify({ providers: { magpie: {
      baseUrl: "http://127.0.0.1:" + gatewayPort + "/v1", apiKey: "offline-secret",
      models: [
        { id: models[1], api: "openai-responses" },
        { id: models[2], api: "anthropic-messages", baseUrl: "http://127.0.0.1:" + gatewayPort + "/anthropic" },
      ],
    } } }));
    // The executable must ignore config files in an arbitrary working directory.
    await writeFile(join(directory, ".env"), "API_KEY=unexpected-key\n");
    await writeFile(join(directory, "bunfig.toml"), "not valid toml [[[\n");
    const bin = join(directory, "bin");
    await mkdir(bin);
    const opened = join(directory, "opened-url");
    if (process.platform !== "win32") {
      const opener = join(bin, process.platform === "darwin" ? "open" : "xdg-open");
      await writeFile(opener, '#!/bin/sh\nprintf "%s\\n" "$@" >> "$PULSAR_OPEN_LOG"\n');
      await chmod(opener, 0o755);
    }
    const cacheRoot = join(directory, "cache");
    await writeFingerprintCache(join(cacheRoot, "lmfpd/data.bin"));
    const env = { PATH: bin, SYSTEMROOT: process.env.SYSTEMROOT, PULSAR_OPEN_LOG: opened, XDG_CACHE_HOME: cacheRoot };
    const options = { cwd: directory, env, timeout: 10_000 };
    assert.match((await exec(binary, ["--help"], options)).stdout, /--no-open/);
    await assert.rejects(exec(binary, ["--port", "0"], options), /Port must be/);
    await assert.rejects(exec(binary, ["unknown"], options), /Unknown arguments/);
    for (const command of ["models", "probe", "web"]) {
      await assert.rejects(exec(binary, [command, "--config", config], options), /Unknown arguments/);
    }
    const freePort = createServer();
    const port = await listen(freePort);
    await new Promise<void>((resolve) => freePort.close(() => resolve()));
    const args = ["--config", config, "--port", String(port)];
    children.push(await start(binary, [...args, "--no-open"], directory, env));
    const url = "http://127.0.0.1:" + port;
    const page = await fetch(url);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-security-policy") ?? "", /script-src 'self'/);
    const html = await page.text();
    assert.match(html, /id="root"/);
    assert.doesNotMatch(html, /offline-secret/);
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
    assert.ok(assets.some((asset) => asset.endsWith(".js")));
    assert.ok(assets.some((asset) => asset.endsWith(".css")));
    for (const path of assets) {
      const asset = await fetch(url + path);
      assert.equal(asset.status, 200, path);
      assert.ok((await asset.arrayBuffer()).byteLength > 0);
    }
    for (const path of ["/assets/missing.js", "/models.json", "/assets/%2e%2e%2fmodels.json"]) {
      assert.equal((await fetch(url + path)).status, 404);
    }
    assert.equal((await fetch(url + "/api/models", { headers: { origin: "https://example.com" } })).status, 403);
    assert.equal(requests.length, 0, "startup and browsing must not run inference");
    assert.equal(existsSync(opened), false, "--no-open must not launch a browser");
    const probe = await fetch(url + "/api/probe", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ modelIds: models }),
    });
    const events = (await probe.text()).trim().split("\n").map((line) => JSON.parse(line));
    assert.equal(events.filter((event) => event.type === "started").length, 3);
    assert.ok(events.filter((event) => event.type !== "started").every((event) => event.status === "ok"));
    assert.equal(requests.length, 3);
    assert.ok(requests.every((request) => /^pi\/1\.10\.0 /.test(request.userAgent ?? "")));
    fingerprint = true;
    for (const modelId of models) {
      const result = await fetch(url + "/api/fingerprint", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelId }),
      });
      const report = await result.json();
      assert.equal(result.status, 200, JSON.stringify(report));
      assert.equal(report.samples, 3);
      assert.equal(report.candidates.length, 5, "the SDK must read the independent data cache");
      assert.equal(report.candidates[0].model, "fixture-0");
    }
    assert.equal(requests.length, 12);
    rejectRequests = true;
    const failure = await fetch(url + "/api/fingerprint", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelId: models[0] }),
    });
    assert.equal(failure.status, 502);
    assert.doesNotMatch(await failure.text(), /offline-secret|private-upstream-body/);
    await assert.rejects(exec(binary, args, options), /Unable to start Pulsar/);
    assert.equal(existsSync(opened), false, "a port conflict must not open the browser");
    await stop(children[0]);
    if (process.platform !== "win32") {
      children.push(await start(binary, args, directory, env));
      for (let attempt = 0; attempt < 100 && !existsSync(opened); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.equal((await readFile(opened, "utf8")).trim(), url);
    }
  } finally {
    for (const child of children) await stop(child);
    gateway.closeAllConnections();
    await new Promise<void>((resolve) => gateway.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});
