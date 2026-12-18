import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { Model as PiModel } from "@earendil-works/pi-ai";

const apiSchema = z.enum(["openai-completions", "openai-responses", "anthropic-messages"]);
const objectSchema = z.record(z.string(), z.unknown());
const headersSchema = z.record(z.string(), z.string());
const levels = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
const endpointSchema = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
});
const modelOptionsSchema = z.object({
  name: z.string().optional(),
  reasoning: z.boolean().optional(),
  contextWindow: z.number().positive().optional(),
  maxTokens: z.number().int().positive().optional(),
  input: z.array(z.enum(["text", "image"])).optional(),
  cost: z.object({ input: z.number(), output: z.number(), cacheRead: z.number(), cacheWrite: z.number() }).partial().optional(),
  thinkingLevelMap: z.record(z.string(), z.string().nullable()).optional(),
  headers: headersSchema.optional(),
  compat: objectSchema.optional(),
  samplingParams: objectSchema.optional(),
  samplingParamsByThinkingLevel: z.record(z.string(), objectSchema).optional(),
});
const providerSchema = z.object({
  baseUrl: endpointSchema,
  api: apiSchema.default("openai-completions"),
  apiKey: z.string().optional(),
  authHeader: z.boolean().optional(),
  headers: headersSchema.optional(),
  compat: objectSchema.optional(),
  models: z.array(modelOptionsSchema.extend({ id: z.string().min(1), api: apiSchema.optional(), baseUrl: endpointSchema.optional() })).optional(),
  modelOverrides: z.record(z.string(), modelOptionsSchema).optional(),
});
export type ProbeApi = z.infer<typeof apiSchema>;
export type MagpieConfig = { baseUrl: string; headers: Record<string, string>; provider?: z.infer<typeof providerSchema> };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resolveValue(value: unknown): string {
  if (typeof value !== "string") throw new Error("Pi 凭据配置应为字符串");
  if (value.startsWith("!")) throw new Error("暂不支持 Pi 的命令型凭据；请改为环境变量名或直接值");
  return value.replace(/\$(\$|!|\{[A-Za-z_][A-Za-z0-9_]*\}|[A-Za-z_][A-Za-z0-9_]*)/g, (_match, reference: string) => {
    if (reference === "$" || reference === "!") return reference;
    const name = reference.startsWith("{") ? reference.slice(1, -1) : reference;
    const resolved = process.env[name];
    if (!resolved) throw new Error("Pi 配置引用的环境变量未设置：" + name);
    return resolved;
  });
}

export function parseMagpieConfig(document: unknown): MagpieConfig {
  if (!isRecord(document) || !isRecord(document.providers) || !isRecord(document.providers.magpie)) {
    throw new Error("Pi 配置中没有找到 magpie provider");
  }
  const parsed = providerSchema.safeParse(document.providers.magpie);
  if (!parsed.success) throw new Error("magpie provider 配置无效；请检查地址、模型字段及 API（支持 OpenAI Completions、Responses 和 Anthropic Messages）");
  const provider = parsed.data;
  if (provider.apiKey !== undefined) provider.apiKey = resolveValue(provider.apiKey);
  if (provider.authHeader && !provider.apiKey) throw new Error("Pi authHeader 需要有效 apiKey");
  const headers: Record<string, string> = {};
  if (provider.apiKey && provider.authHeader !== false) {
    headers.authorization = "Bearer " + provider.apiKey;
  }
  Object.assign(headers, resolveHeaders(provider.headers));
  headers["content-type"] = "application/json";
  return { baseUrl: provider.baseUrl.replace(/\/+$/, ""), headers, provider };
}

function resolveHeaders(headers?: Record<string, string>) {
  return Object.fromEntries(Object.entries(headers ?? {}).map(([name, value]) => [name.toLowerCase(), resolveValue(value)]));
}

// Match Pi 1.10's field-wise merge, including its nested compatibility maps.
function mergeCompat(...layers: (Record<string, unknown> | undefined)[]) {
  const merged: Record<string, unknown> = {};
  for (const layer of layers) {
    for (const [key, value] of Object.entries(layer ?? {})) {
      merged[key] = ["openRouterRouting", "vercelGatewayRouting", "chatTemplateKwargs", "chatTemplateArgs"].includes(key) && isRecord(value)
        ? { ...(isRecord(merged[key]) ? merged[key] : {}), ...value } : value;
    }
  }
  return merged;
}

export function resolveProbeModel(config: MagpieConfig, modelId: string): PiModel<ProbeApi> {
  const provider = config.provider;
  const definition = provider?.models?.find((model) => model.id === modelId);
  const override = provider?.modelOverrides?.[modelId];
  const headers = provider ? resolveHeaders(provider.headers) : { ...config.headers };
  if (provider?.authHeader) headers.authorization = "Bearer " + provider.apiKey;
  // Pi's model-definition headers win over modelOverrides headers.
  Object.assign(headers, resolveHeaders(override?.headers), resolveHeaders(definition?.headers));
  const samplingParamsByThinkingLevel = Object.fromEntries(levels.map((level) => [level, {
    ...definition?.samplingParamsByThinkingLevel?.[level], ...override?.samplingParamsByThinkingLevel?.[level],
  }]));
  return {
    ...definition, ...override,
    id: modelId, provider: "magpie",
    api: definition?.api ?? provider?.api ?? "openai-completions",
    baseUrl: definition?.baseUrl ?? config.baseUrl,
    name: override?.name ?? definition?.name ?? modelId,
    reasoning: override?.reasoning ?? definition?.reasoning ?? false,
    input: override?.input ?? definition?.input ?? ["text"],
    contextWindow: override?.contextWindow ?? definition?.contextWindow ?? 128000,
    maxTokens: override?.maxTokens ?? definition?.maxTokens ?? 16384,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ...definition?.cost, ...override?.cost },
    thinkingLevelMap: { ...definition?.thinkingLevelMap, ...override?.thinkingLevelMap },
    samplingParams: { ...definition?.samplingParams, ...override?.samplingParams },
    samplingParamsByThinkingLevel,
    compat: mergeCompat(provider?.compat, definition?.compat, override?.compat),
    headers,
  };
}

export async function loadMagpieConfig(configPath?: string): Promise<MagpieConfig> {
  const path = configPath ?? join(homedir(), ".pi", "agent", "models.json");
  let raw: string;
  try { raw = await readFile(path, "utf8"); }
  catch { throw new Error("无法读取 Pi models.json；可通过 --config 指定路径"); }
  let document: unknown;
  try { document = JSON.parse(raw); }
  catch { throw new Error("Pi models.json 不是有效 JSON"); }
  return parseMagpieConfig(document);
}

