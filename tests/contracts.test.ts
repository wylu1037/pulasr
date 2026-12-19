import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_OPTIONS, probeOptionsSchema, probeRequestSchema, providerInfoSchema, searchOptionsSchema } from "../src/contracts.ts";
import { probeSettingsSchema } from "../web/src/probe-settings.ts";
import { parseProbeEvent } from "../web/src/probe-result.ts";
import { zodResolver } from "@hookform/resolvers/zod";

test("probe requests default omitted options and reject implicit number coercion", () => {
  assert.deepEqual(probeRequestSchema.parse({ modelIds: ["route/model"] }), { modelIds: ["route/model"], ...DEFAULT_OPTIONS });
  for (const field of ["concurrency", "timeoutMs"]) {
    for (const value of ["2", true, false, null, [], {}, "", NaN, Infinity, -1, 1.5]) {
      assert.equal(probeRequestSchema.safeParse({ modelIds: ["route/model"], [field]: value }).success, false, field + "=" + String(value));
    }
  }
  assert.equal(probeRequestSchema.safeParse({ modelIds: [""] }).success, false);
  assert.equal(probeRequestSchema.safeParse({ modelIds: [3] }).success, false);
});

test("search schemas keep defaults and all four matching modes", () => {
  assert.deepEqual(searchOptionsSchema.parse({}), { query: "", mode: "strict", provider: "" });
  for (const mode of ["strict", "normalized", "contains", "normalized-contains"]) {
    assert.equal(searchOptionsSchema.parse({ mode }).mode, mode);
  }
  assert.equal(searchOptionsSchema.safeParse({ mode: "unknown" }).success, false);
});

test("settings use seconds with millisecond precision while the API retains its lower limit", () => {
  assert.equal(probeOptionsSchema.safeParse({ concurrency: 1, timeoutMs: 100 }).success, true);
  for (const [timeout, timeoutMs] of [["1", 1000], ["1.001", 1001], ["1.5", 1500], [" 20 ", 20000], ["120", 120000], ["121", 121000], ["359.999", 359999], ["360", 360000]] as const) {
    const settings = probeSettingsSchema.parse({ concurrency: "4", timeout });
    assert.deepEqual(settings, { concurrency: 4, timeoutMs });
    assert.equal(probeOptionsSchema.safeParse(settings).success, true);
  }
  for (const timeout of ["", " ", "abc", "0.1", "0", "360.001", "361", "1.0001", "Infinity", "0x14", "1e2", "-1"]) {
    const result = probeSettingsSchema.safeParse({ concurrency: "2", timeout });
    assert.equal(result.success, false, timeout);
    if (!result.success) {
      assert.deepEqual(result.error.issues[0].path, ["timeout"]);
      assert.equal(result.error.issues[0].message, "请输入 1–360 秒（最多 6 分钟），最多三位小数");
    }
  }
  assert.equal(probeOptionsSchema.safeParse({ concurrency: 1, timeoutMs: 360001 }).success, false);
});

test("form resolver returns field errors without submitting invalid settings", async () => {
  const resolve = zodResolver(probeSettingsSchema);
  const options = { fields: {}, shouldUseNativeValidation: false };
  const invalid = await resolve({ concurrency: "5", timeout: "" }, undefined, options);
  assert.deepEqual(invalid.values, {});
  assert.equal(invalid.errors.concurrency?.message, "请选择 1–4 的并发数");
  assert.equal(invalid.errors.timeout?.message, "请输入 1–360 秒（最多 6 分钟），最多三位小数");
  const valid = await resolve({ concurrency: "2", timeout: "1.001" }, undefined, options);
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.values, { concurrency: 2, timeoutMs: 1001 });
});

test("stream result validation rejects missing or invalid fields without exposing raw content", () => {
  const result = { modelId: "route/model", status: "ok", elapsedMs: 12, httpStatus: 200, detail: "OK" };
  assert.deepEqual(parseProbeEvent(JSON.stringify(result)), result);
  for (const body of [null, {}, { ...result, status: "pending" }, { ...result, elapsedMs: "12" }, { ...result, elapsedMs: -1 }, { ...result, httpStatus: 600 }, { ...result, detail: null }]) {
    assert.throws(() => parseProbeEvent(JSON.stringify(body)), { message: "探测返回了无效的数据" });
  }
  assert.throws(() => parseProbeEvent("private-upstream-content"), { message: "探测返回了无效的数据" });
  assert.deepEqual(parseProbeEvent(JSON.stringify({ ...result, secret: "private" })), result);
});

test("probe stream accepts only well-formed start events without result fields", () => {
  assert.deepEqual(parseProbeEvent(JSON.stringify({ type: "started", modelId: "route/model" })), { type: "started", modelId: "route/model" });
  for (const event of [{ type: "started" }, { type: "started", modelId: "" }, { type: "started", modelId: 3 }, { type: "queued", modelId: "route/model" }, { type: "started", modelId: "route/model", detail: "private" }]) {
    assert.throws(() => parseProbeEvent(JSON.stringify(event)), { message: "探测返回了无效的数据" });
  }
});

test("provider responses only accept HTTP origins for clickable websites", () => {
  const provider = { id: "a", name: "A", enabled: true };
  assert.equal(providerInfoSchema.safeParse(provider).success, true);
  assert.equal(providerInfoSchema.safeParse({ ...provider, website: "https://example.com" }).success, true);
  for (const website of ["javascript:alert(1)", "not a URL", "https://user:secret@example.com", "https://example.com/path", "https://example.com?token=secret"]) {
    assert.equal(providerInfoSchema.safeParse({ ...provider, website }).success, false);
  }
});
