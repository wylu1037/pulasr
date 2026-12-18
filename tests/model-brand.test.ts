import assert from "node:assert/strict";
import test from "node:test";
import { modelBrand } from "../web/src/model-brand.ts";
import { groupModels } from "../web/src/provider-models.ts";

const model = (id: string, name = "", provider = "gateway") => ({ id, name, provider, owner: provider });

test("model logos recognize supported families and upstream namespaces", () => {
  const cases = [
    ["gateway/gpt-6-astra", "openai"], ["gateway/gpt-oss-120b", "openai"],
    ["gateway/chatgpt-4o-latest", "openai"], ["gateway/o3-mini", "openai"],
    ["gateway/o1", "openai"], ["gateway/o4-mini", "openai"],
    ["gateway/anthropic/claude-sonnet-4-5", "claude"],
    ["gateway/google/GEMINI-3-PRO", "gemini"],
    ["gateway/deepseek/flash", "deepseek"], ["gateway/DeepSeek-R1-Distill-Qwen-32B", "deepseek"],
    ["gateway/GLM-4.7", "glm"], ["gateway/chatglm3-6b", "glm"],
    ["gateway/muse-spark", "muse"],
  ];
  for (const [id, expected] of cases) assert.equal(modelBrand(model(id)), expected, id);
});

test("model identity takes precedence over labels and never uses the gateway brand", () => {
  assert.equal(modelBrand(model("gateway/gemini-3-pro", "Claude")), "gemini");
  assert.equal(modelBrand(model("gateway/custom-id", "DeepSeek V3")), "deepseek");
  assert.equal(modelBrand(model("claude/gpt-4o", "", "claude")), "openai");
  assert.equal(modelBrand(model("claude/custom-id", "", "claude")), undefined);
  for (const id of ["gateway/custom-id", "gateway/museum", "gateway/glmproxy", "gateway/not-gpt-4o"]) {
    assert.equal(modelBrand(model(id)), undefined, id);
  }
});

test("a card logo follows the selected model, including unknown selections", () => {
  const models = [model("gateway/gpt-4o"), model("gateway/claude-sonnet-4-5"), model("gateway/custom-id")];
  const selectedBrand = (id: string) => modelBrand(groupModels(models, { gateway: id })[0].selected);
  assert.equal(selectedBrand(models[0].id), "openai");
  assert.equal(selectedBrand(models[1].id), "claude");
  assert.equal(selectedBrand(models[2].id), undefined);
});
