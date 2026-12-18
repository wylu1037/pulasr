import assert from "node:assert/strict";
import test from "node:test";
import { readJsonResponse } from "../web/src/response-json.ts";
import { catalogSchema } from "../src/contracts.ts";

test("empty HTTP errors report the status and suggest checking the service", async () => {
  await assert.rejects(readJsonResponse(new Response("", { status: 502 })), {
    message: "请求失败（HTTP 502），请确认服务正常后重试",
  });
});

test("non-JSON errors preserve the HTTP status without exposing response content", async () => {
  await assert.rejects(readJsonResponse(new Response("<html>private proxy details</html>", { status: 500 })), {
    message: "请求失败（HTTP 500），请确认服务正常后重试",
  });
});

test("invalid JSON in successful responses reports an invalid server response", async () => {
  await assert.rejects(readJsonResponse(new Response("")), { message: "服务返回了无效的数据，请刷新后重试" });
});

test("JSON API errors retain their existing message", async () => {
  await assert.rejects(readJsonResponse(Response.json({ error: "匹配模式无效" }, { status: 400 })), { message: "匹配模式无效" });
});

test("successful JSON responses retain their data", async () => {
  const catalog = { models: [], total: 0, providers: [] };
  assert.deepEqual(await readJsonResponse(Response.json(catalog), catalogSchema), catalog);
});

test("valid JSON with the wrong response shape produces a safe error", async () => {
  for (const payload of [null, {}, { models: [], total: "0", providers: [] }, { models: [{ id: "a" }], total: 1, providers: ["a"] }]) {
    await assert.rejects(readJsonResponse(Response.json(payload), catalogSchema), { message: "服务返回了无效的数据，请刷新后重试" });
  }
});

test("aborting a response is not reported as malformed JSON", async () => {
  const aborted = new DOMException("Request aborted", "AbortError");
  const response = new Response(new ReadableStream({ start(controller) { controller.error(aborted); } }));
  await assert.rejects(readJsonResponse(response), (error) => error === aborted);
});
