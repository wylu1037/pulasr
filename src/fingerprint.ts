import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { z } from "zod";
import { resolveProbeModel, type MagpieConfig } from "./config.ts";
import type { FingerprintResult } from "./contracts.ts";
import { embedded } from "./embedded.ts";

const execute = promisify(execFile);
const require = createRequire(import.meta.url);
const apiNames = { "openai-completions": "chatcompletion", "openai-responses": "responses", "anthropic-messages": "message" };
const reportSchema = z.object({
  schema: z.literal("fpd-detection-v1"),
  cancelled: z.literal(false),
  request: z.object({ model: z.string() }),
  analysis: z.object({
    used_outputs: z.number().int().min(0).max(3),
    probability_status: z.string(),
    results: z.array(z.object({ model: z.string(), display_name: z.string(), probability: z.number().min(0).max(1).nullable() })),
  }).optional(),
});

export class FingerprintError extends Error {}

export function fingerprintCommand(config: MagpieConfig, modelId: string) {
  if (modelId.trim() !== modelId || /[,\r\n\0]/.test(modelId)) throw new FingerprintError("lmfpd 不支持此模型 ID 格式");
  const model = resolveProbeModel(config, modelId);
  const headers = new Headers(model.headers);
  const authorization = headers.get("authorization");
  const apiKey = model.api === "anthropic-messages"
    ? headers.get("x-api-key") ?? config.provider?.apiKey
    : authorization?.match(/^Bearer\s+(.+)$/i)?.[1] ?? config.provider?.apiKey;
  // lmfpd has no custom-header option. Do not silently discard required headers.
  const supported = new Set(["content-type", model.api === "anthropic-messages" ? "x-api-key" : "authorization"]);
  if ([...headers.keys()].some((name) => !supported.has(name)) ||
      (authorization && !/^Bearer\s+\S+/i.test(authorization)) || config.provider?.authHeader === false) {
    throw new FingerprintError("当前模型使用自定义请求头，lmfpd 暂不支持此配置");
  }
  if (!apiKey?.trim()) throw new FingerprintError("未找到指纹检查所需的 API 密钥");
  return {
    args: [...(embedded.fingerprint ?? [require.resolve("lmfpd/bin/fpd.js")]), "--json", "--no-update-check", "--api", apiNames[model.api],
      "--count", "3", "--parallel", "3", "--repeat", "1", "--retries", "0", "--timeout", "120"],
    // No shell invocation; credentials remain in the child environment.
    env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, BASE_URL: model.baseUrl, API_KEY: apiKey, MODEL: modelId, NO_COLOR: "1" },
  };
}

export function parseFingerprintReport(raw: string, modelId: string, elapsedMs: number): FingerprintResult {
  let report;
  try { report = reportSchema.parse(JSON.parse(raw)); }
  catch { throw new FingerprintError("指纹检查未返回有效结果，请检查模型连接或稍后重试"); }
  if (report.request.model !== modelId) throw new FingerprintError("指纹检查返回的模型 ID 不匹配");
  // Only expose reference-bank rankings, never raw samples, requests or CLI errors.
  return {
    modelId, elapsedMs, samples: report.analysis?.used_outputs ?? 0,
    candidates: (report.analysis?.results ?? []).slice(0, 5).map((item) => ({
      model: item.model, name: item.display_name,
      probability: report.analysis?.used_outputs === 3 && report.analysis.probability_status === "reference_calibrated" ? item.probability : null,
    })),
  };
}

export async function runFingerprint(config: MagpieConfig, modelId: string, signal?: AbortSignal): Promise<FingerprintResult> {
  const { args, env } = fingerprintCommand(config, modelId);
  const started = Date.now();
  let stdout: string;
  try {
    ({ stdout } = await execute(process.execPath, args, {
      env, signal, timeout: 180_000, killSignal: "SIGKILL", maxBuffer: 2 * 1024 * 1024, encoding: "utf8", windowsHide: true,
    }));
  } catch (error) {
    // execFile errors contain stdout, stderr and command details; never return them.
    if (signal?.aborted) throw new FingerprintError("指纹检查已取消");
    if (Date.now() - started >= 180_000 && error && typeof error === "object" && "killed" in error && error.killed) throw new FingerprintError("指纹检查超过 3 分钟，已停止");
    // An unscorable fingerprint is a valid outcome; lmfpd also exits 1 for it.
    if (error && typeof error === "object" && "code" in error && error.code === 1 && "stdout" in error && typeof error.stdout === "string") {
      try {
        const result = parseFingerprintReport(error.stdout, modelId, Date.now() - started);
        if (result.samples > 0) return result;
      } catch { /* Keep malformed output and upstream errors private. */ }
    }
    throw new FingerprintError("指纹检查失败，请确认模型连接、协议及 lmfpd 是否支持该模型");
  }
  return parseFingerprintReport(stdout, modelId, Date.now() - started);
}
