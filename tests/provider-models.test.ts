import assert from "node:assert/strict";
import test from "node:test";
import { groupModels } from "../web/src/provider-models.ts";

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
