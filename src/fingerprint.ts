import { loadDetector, type DetectConfig, type Detector } from "lmfpd-sdk";
import { z } from "zod";
import { resolveProbeModel, type MagpieConfig } from "./config.ts";
import type { FingerprintResult } from "./contracts.ts";

const apiNames = { "openai-completions": "chat_completions", "openai-responses": "responses", "anthropic-messages": "messages" } as const;
const analysisSchema = z.object({
  used_outputs: z.number().int().min(1).max(3),
  probability_status: z.string(),
  results: z.array(z.object({ model: z.string(), display_name: z.string(), probability: z.number().min(0).max(1).nullable() })),
});
const FAILURE_MESSAGE = "指纹检查失败，请确认模型连接、协议及 lmfpd 是否支持该模型";

export class FingerprintError extends Error {}

export function fingerprintConfig(config: MagpieConfig, modelId: string): DetectConfig {
  if (modelId.trim() !== modelId || /[,\r\n\0]/.test(modelId)) throw new FingerprintError("lmfpd 不支持此模型 ID 格式");
  const model = resolveProbeModel(config, modelId);
  const headers = new Headers(model.headers);
  const authorization = headers.get("authorization");
  const apiKey = model.api === "anthropic-messages"
    ? headers.get("x-api-key") ?? config.provider?.apiKey
    : authorization?.match(/^Bearer\s+(.+)$/i)?.[1] ?? config.provider?.apiKey;
  // The SDK has no custom-header option. Do not silently discard required headers.
  const supported = new Set(["content-type", model.api === "anthropic-messages" ? "x-api-key" : "authorization"]);
  if ([...headers.keys()].some((name) => !supported.has(name)) ||
      (authorization && !/^Bearer\s+\S+/i.test(authorization)) || config.provider?.authHeader === false) {
    throw new FingerprintError("当前模型使用自定义请求头，lmfpd 暂不支持此配置");
  }
  if (!apiKey?.trim()) throw new FingerprintError("未找到指纹检查所需的 API 密钥");
  return { baseUrl: model.baseUrl, apiKey, model: modelId, api: apiNames[model.api], count: 3, parallel: 3, timeout: 120 };
}

export function summarizeFingerprint(analysis: unknown, modelId: string, elapsedMs: number): FingerprintResult {
  const parsed = analysisSchema.safeParse(analysis);
  if (!parsed.success) throw new FingerprintError(FAILURE_MESSAGE);
  const report = parsed.data;
  // Only expose reference-bank rankings, never raw samples, requests or upstream errors.
  return {
    modelId, elapsedMs, samples: report.used_outputs,
    candidates: report.results.slice(0, 5).map((item) => ({
      model: item.model, name: item.display_name,
      probability: report.used_outputs === 3 && report.probability_status === "reference_calibrated" ? item.probability : null,
    })),
  };
}

export async function runFingerprint(config: MagpieConfig, modelId: string, signal?: AbortSignal,
  load: () => Promise<Pick<Detector, "detect">> = loadDetector): Promise<FingerprintResult> {
  const request = fingerprintConfig(config, modelId);
  if (signal?.aborted) throw new FingerprintError("指纹检查已取消");
  const started = Date.now();
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), 180_000);
  timer.unref();
  const active = AbortSignal.any([deadline.signal, ...(signal ? [signal] : [])]);
  let loading = true;
  let onAbort: () => void = () => {};
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(active.reason);
    active.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([aborted, (async () => {
      // Load each time so refreshed SDK data is picked up on the next check.
      const detector = await load();
      // SDK cache downloads are not abortable; never start sampling after cancellation.
      active.throwIfAborted();
      loading = false;
      const result = await detector.detect(request, { signal: active });
      active.throwIfAborted();
      return summarizeFingerprint(result.analysis, modelId, Date.now() - started);
    })()]);
  } catch {
    if (signal?.aborted) throw new FingerprintError("指纹检查已取消");
    if (deadline.signal.aborted) throw new FingerprintError("指纹检查超过 3 分钟，已停止");
    if (loading) throw new FingerprintError("指纹参考数据加载失败，请检查网络连接或更新 Pulsar 后重试");
    throw new FingerprintError(FAILURE_MESSAGE);
  } finally {
    clearTimeout(timer);
    active.removeEventListener("abort", onAbort);
  }
}
