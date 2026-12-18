import assert from "node:assert/strict";
import test from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { detectPlatform, identifyPlatform, loadProviderInfo, parseProviderInfo } from "../src/provider-info.ts";
import { shellQuote } from "../web/src/provider-models.ts";

test("provider metadata allows only display fields and sanitized origins, never secrets or API dialects", () => {
  const info = parseProviderInfo({ providers: [
    { id: "alpha", name: "Alpha", chat: "https://user:password@relay.example/v1/secret?token=secret#secret", baseAPI: "chat", key: "secret", keys: ["secret"], headers: { authorization: "secret" } },
    { id: "beta", name: "", responses: "https://beta.example/v1", off: true },
    { id: "unsafe", chat: "javascript:alert(1)" },
    { id: "auto", chat: "https://wrong.example" },
    { id: "unrelated", chat: "https://unrelated.example" },
  ] }, ["alpha", "beta", "unsafe", "auto"]);
  assert.deepEqual(info, [
    { id: "alpha", name: "Alpha", enabled: true, website: "https://relay.example" },
    { id: "beta", name: "beta", enabled: false, website: "https://beta.example" },
    { id: "unsafe", name: "unsafe", enabled: true },
  ]);
  assert.equal(JSON.stringify(info).includes("secret"), false);
  assert.deepEqual(parseProviderInfo(null, []), []);
});

test("platform detection requires explicit branding and does not guess from model or protocol names", () => {
  assert.equal(identifyPlatform("<head><title>Sub2API - AI API Gateway</title></head>"), "sub2api");
  assert.equal(identifyPlatform("<head><title>New API</title></head>"), "new-api");
  assert.equal(identifyPlatform("<head><title>Relay</title><script>localStorage.getItem('newapi:theme:v1:mode')</script></head>"), "new-api");
  assert.equal(identifyPlatform("<head><title>Relay</title></head><p>new-api sub2api chat responses</p>"), undefined);
  assert.equal(identifyPlatform("<head><title>New API documentation</title></head>"), undefined);
});

test("public platform lookup sends no credentials, disallows redirects and fails softly", async () => {
  const platform = await detectPlatform("https://relay.example", async (url, init) => {
    assert.equal(url, "https://relay.example/");
    assert.deepEqual(init.headers, { accept: "text/html" });
    assert.equal(init.redirect, "error");
    assert.equal(init.method, "GET");
    return new Response("<head><title>New API</title></head>", { headers: { "content-type": "text/html" } });
  });
  assert.equal(platform, "new-api");
  assert.equal(await detectPlatform("https://relay.example", async () => { throw new Error("offline"); }), undefined);
  assert.equal(await detectPlatform("https://relay.example", async () => new Response("<title>New API</title>", { headers: { "content-type": "application/json" } })), undefined);
  assert.equal(await detectPlatform("https://relay.example", async () => new Response("x".repeat(131073), { headers: { "content-type": "text/html" } })), undefined);
});

test("remote and alternate local gateways are not enriched with this machine's Magpie data", async () => {
  for (const baseUrl of ["https://magpie.example/v1", "http://127.0.0.1:9999/v1"]) {
    assert.deepEqual(await loadProviderInfo({ baseUrl, headers: { authorization: "secret" } }, ["alpha"], async () => { throw new Error("must not fetch"); }), []);
  }
});

test("copied terminal command preserves model IDs as a single literal shell argument", async () => {
  const value = "provider/model' with spaces; $(printf injected)";
  const result = await promisify(execFile)("/bin/sh", ["-c", "printf '%s' " + shellQuote(value)]);
  assert.equal(result.stdout, value);
});
