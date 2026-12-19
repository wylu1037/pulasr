import assert from "node:assert/strict";
import test from "node:test";
import { countProviderResults, groupModels, resultLabel, type DisplayResult } from "../web/src/provider-models.ts";

const models = [
  { id: "a/first", provider: "a", name: "", owner: "a" },
  { id: "b/first", provider: "b", name: "", owner: "b" },
  { id: "a/second", provider: "a", name: "", owner: "a" },
];

test("provider cards retain selection and batch one model per visible provider", () => {
  const groups = groupModels(models, { a: "a/second" });
  assert.deepEqual(groups.map((group) => group.selected.id), ["a/second", "b/first"]);
  assert.equal(groups[0].models.length, 2);
});

test("filtering away a selection falls back to a visible model", () => {
  const groups = groupModels(models.slice(0, 2), { a: "a/second" });
  assert.deepEqual(groups.map((group) => group.selected.id), ["a/first", "b/first"]);
  assert.deepEqual(groupModels([], { a: "a/second" }), []);
});

test("provider selection filters by exact ID and limits the batch to that provider", () => {
  const catalog = [...models, { id: "aa/first", provider: "aa", name: "a", owner: "aa" }];
  assert.deepEqual(groupModels(catalog, { a: "a/second" }, "a").map((group) => group.selected.id), ["a/second"]);
  assert.deepEqual(groupModels(catalog, {}, "missing"), []);
  assert.equal(groupModels(catalog, {}, "").length, 3);
});

const result = (modelId: string, status: Exclude<DisplayResult["status"], "pending" | "queued">): DisplayResult => ({ modelId, status, elapsedMs: 100, httpStatus: 200, detail: "test" });

test("queued and running cards both count as waiting with distinct labels", () => {
  const results: Record<string, DisplayResult> = { "a/first": { status: "pending" }, "b/first": { status: "queued" } };
  assert.deepEqual(countProviderResults(groupModels(models, {}), results), { success: 0, failure: 0, waiting: 2 });
  assert.equal(resultLabel(results["a/first"]), "探测中");
  assert.equal(resultLabel(results["b/first"]), "等待中");
});

test("toolbar counts retain other card results during a single-model retry", () => {
  const groups = groupModels(models, {});
  const results: Record<string, DisplayResult> = {
    "a/first": result("a/first", "ok"),
    "b/first": result("b/first", "timeout"),
    "a/second": result("a/second", "ok"),
  };
  assert.deepEqual(countProviderResults(groups, results), { success: 1, failure: 1, waiting: 0 });
  results["b/first"] = { status: "pending" };
  assert.deepEqual(countProviderResults(groups, results), { success: 1, failure: 0, waiting: 1 });
  results["b/first"] = result("b/first", "ok");
  assert.deepEqual(countProviderResults(groups, results), { success: 2, failure: 0, waiting: 0 });
});

test("toolbar counts follow provider filters and selected models, including empty lists", () => {
  const results = { "a/first": result("a/first", "ok"), "b/first": result("b/first", "timeout") };
  assert.deepEqual(countProviderResults(groupModels(models, {}, "a"), results), { success: 1, failure: 0, waiting: 0 });
  assert.deepEqual(countProviderResults(groupModels(models, { a: "a/second" }), results), { success: 0, failure: 1, waiting: 1 });
  assert.deepEqual(countProviderResults([], results), { success: 0, failure: 0, waiting: 0 });
  assert.deepEqual(countProviderResults(groupModels(models, {}), {}), { success: 0, failure: 0, waiting: 2 });
});

test("toolbar counts every unsuccessful result as a failure", () => {
  const failures = ["empty", "http_error", "invalid_response", "timeout", "network_error"] as const;
  const catalog = failures.map((status) => ({ id: status + "/model", provider: status, name: "", owner: "" }));
  const results = Object.fromEntries(catalog.map((model, index) => [model.id, result(model.id, failures[index])]));
  assert.deepEqual(countProviderResults(groupModels(catalog, {}), results), { success: 0, failure: 5, waiting: 0 });
});
