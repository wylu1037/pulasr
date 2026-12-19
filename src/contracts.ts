import { z } from "zod";

// Shared with the browser; validation must work under the production CSP.
z.config({ jitless: true });

export const DEFAULT_OPTIONS = { concurrency: 2, timeoutMs: 20_000 };
export const MAX_PROBE_TIMEOUT_MS = 360_000;
const concurrencyError = "并发数必须是 1–4 的整数";
const timeoutError = "超时必须是 100–360000 毫秒的整数";
export const concurrencySchema = z.number({ error: concurrencyError }).int(concurrencyError).min(1, concurrencyError).max(4, concurrencyError);
export const timeoutSchema = z.number({ error: timeoutError }).int(timeoutError).min(100, timeoutError).max(MAX_PROBE_TIMEOUT_MS, timeoutError);
export const probeOptionsSchema = z.object({ concurrency: concurrencySchema, timeoutMs: timeoutSchema });
export const probeRequestSchema = probeOptionsSchema.extend({
  concurrency: concurrencySchema.default(DEFAULT_OPTIONS.concurrency),
  timeoutMs: timeoutSchema.default(DEFAULT_OPTIONS.timeoutMs),
  modelIds: z.array(z.string().min(1, "模型 ID 不能为空"), { error: "请选择 1–100 个模型" }).min(1, "请选择 1–100 个模型").max(100, "请选择 1–100 个模型"),
});
export const matchModeSchema = z.enum(["strict", "normalized", "contains", "normalized-contains"], { error: "匹配模式无效" });
export const searchOptionsSchema = z.object({
  query: z.string().default(""),
  mode: matchModeSchema.default("strict"),
  provider: z.string().default(""),
});

export const modelSchema = z.object({ id: z.string().min(1), name: z.string(), owner: z.string(), provider: z.string() });
export const catalogSchema = z.object({ models: z.array(modelSchema), total: z.number().int().nonnegative(), providers: z.array(z.string()) });
const platformSchema = z.enum(["new-api", "sub2api"]);
export const providerInfoSchema = z.object({
  id: z.string(), name: z.string(), enabled: z.boolean(), platform: platformSchema.optional(),
  website: z.string().refine((value) => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && value === url.origin;
    } catch { return false; }
  }).optional(),
});
export const providersSchema = z.object({ providers: z.array(providerInfoSchema) });
export const refreshSchema = z.object({ count: z.number().int().nonnegative() });
export const probeResultSchema = z.object({
  modelId: z.string().min(1),
  status: z.enum(["ok", "empty", "http_error", "invalid_response", "timeout", "network_error"]),
  elapsedMs: z.number().int().nonnegative(),
  httpStatus: z.union([z.literal(0), z.number().int().min(100).max(599)]),
  detail: z.string(),
});

export type Model = z.infer<typeof modelSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
export type MatchMode = z.infer<typeof matchModeSchema>;
export type ProbeOptions = z.infer<typeof probeOptionsSchema>;
export type ProbeResult = z.infer<typeof probeResultSchema>;
export const probeEventSchema = z.union([
  z.object({ type: z.literal("started"), modelId: z.string().min(1) }).strict(),
  probeResultSchema,
]);
export type ProbeEvent = z.infer<typeof probeEventSchema>;
export type ProviderInfo = z.infer<typeof providerInfoSchema>;
export type Platform = z.infer<typeof platformSchema>;

export const fingerprintRequestSchema = z.object({ modelId: z.string().min(1).max(512) }).strict();
export const fingerprintResultSchema = z.object({
  modelId: z.string().min(1),
  elapsedMs: z.number().int().nonnegative(),
  samples: z.number().int().min(0).max(3),
  candidates: z.array(z.object({
    model: z.string(), name: z.string(),
    probability: z.number().min(0).max(1).nullable(),
  })).max(5),
});
export type FingerprintResult = z.infer<typeof fingerprintResultSchema>;
