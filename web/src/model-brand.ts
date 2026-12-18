import type { Model } from "../../src/contracts.ts";

const brands = [
  { id: "openai", pattern: /^(?:gpt|chatgpt)(?:[-_.\s]|\d|$)|^o[134](?:[-_.\s]|$)/i },
  { id: "claude", pattern: /^claude(?:[-_.\s]|\d|$)/i },
  { id: "gemini", pattern: /^gemini(?:[-_.\s]|\d|$)/i },
  { id: "deepseek", pattern: /^deepseek(?:[-_.\s]|\d|$)/i },
  { id: "glm", pattern: /^(?:chat[-_.\s]?)?glm(?:[-_.\s]|\d|$)/i },
  { id: "muse", pattern: /^muse(?:[-_.\s]|\d|$)/i },
] as const;

export function modelBrand(model: Pick<Model, "id" | "name" | "provider">) {
  const prefix = model.provider + "/";
  const id = model.id.startsWith(prefix) ? model.id.slice(prefix.length) : model.id;
  // Prefer the model ID, then upstream namespaces, then the display name; never the gateway name.
  for (const candidate of [...id.split("/").reverse(), model.name]) {
    const brand = brands.find(({ pattern }) => pattern.test(candidate.trim()));
    if (brand) return brand.id;
  }
}
