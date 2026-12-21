import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { promisify } from "node:util";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const run = (args: string[]) => exec(process.execPath, ["src/main.ts", ...args], { cwd: root, timeout: 10_000 });

function englishFailure(expected: RegExp) {
  return (error: Error & { code?: number; stdout?: string; stderr?: string }) => {
    assert.equal(error.code, 1);
    assert.match(error.stderr ?? "", expected);
    assert.doesNotMatch((error.stdout ?? "") + (error.stderr ?? ""), /\p{Script=Han}|private-secret|private-upstream/u);
    return true;
  };
}

test("launcher help only documents web startup options in English", async () => {
  const { stdout, stderr } = await run(["--help"]);
  assert.equal(stderr, "");
  assert.match(stdout, /Usage: pulsar \[options\]/);
  for (const option of ["--port", "--config", "--no-open"]) assert.ok(stdout.includes(option));
  assert.doesNotMatch(stdout, /\p{Script=Han}|pulsar (models|probe|web)|--search|--json/u);
});

test("removed subcommands and invalid startup arguments fail before accessing the gateway", async (t) => {
  await mkdir(join(root, "tmp"), { recursive: true });
  const directory = await mkdtemp(join(root, "tmp/launcher-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let requests = 0;
  const server = createServer((_request, response) => { requests++; response.end("{}"); });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const config = join(directory, "models.json");
  await writeFile(config, JSON.stringify({ providers: { magpie: { baseUrl: "http://127.0.0.1:" + address.port + "/v1", apiKey: "private-secret" } } }));
  for (const args of [["models"], ["probe", "a/model"], ["web"], ["--search", "gpt"], ["--json"], ["--port", "4321", "--port", "4322"]]) {
    await assert.rejects(run([...args, "--config", config]), englishFailure(/Unknown arguments/));
  }
  for (const value of ["0", "65536", "1.5", "invalid"]) {
    await assert.rejects(run(["--port", value, "--config", config]), englishFailure(/Port must be/));
  }
  for (const option of ["--config", "--port"]) {
    await assert.rejects(run([option]), englishFailure(/requires a value/));
  }
  assert.equal(requests, 0);
});

test("configuration and gateway failures use English startup messages without upstream details", async (t) => {
  await mkdir(join(root, "tmp"), { recursive: true });
  const directory = await mkdtemp(join(root, "tmp/launcher-errors-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = join(directory, "models.json");
  await assert.rejects(run(["--config", config]), englishFailure(/Unable to load Pi configuration/));
  for (const contents of ["not json", JSON.stringify({ providers: { other: { apiKey: "private-secret" } } })]) {
    await writeFile(config, contents);
    await assert.rejects(run(["--config", config]), englishFailure(/Unable to load Pi configuration/));
  }
  const server = createServer((_request, response) => {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: "private-secret private-upstream 中文" } }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  await writeFile(config, JSON.stringify({ providers: { magpie: { baseUrl: "http://127.0.0.1:" + address.port + "/v1", apiKey: "private-secret" } } }));
  await assert.rejects(run(["--config", config]), englishFailure(/Unable to load the model catalog/));
});
