import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_OPTIONS, probeOptionsSchema, probeRequestSchema, providerInfoSchema, searchOptionsSchema } from "../src/contracts.ts";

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

test("provider responses only accept HTTP origins for clickable websites", () => {
  const provider = { id: "a", name: "A", enabled: true };
  assert.equal(providerInfoSchema.safeParse(provider).success, true);
  assert.equal(providerInfoSchema.safeParse({ ...provider, website: "https://example.com" }).success, true);
  for (const website of ["javascript:alert(1)", "not a URL", "https://user:secret@example.com", "https://example.com/path", "https://example.com?token=secret"]) {
    assert.equal(providerInfoSchema.safeParse({ ...provider, website }).success, false);
  }
});
