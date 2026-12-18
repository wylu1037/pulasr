import { isRecord, type MagpieConfig } from "./config.ts";
import { probeRequest } from "./probe-request.ts";

export type Model = { id: string; name: string; owner: string; provider: string };
export type MatchMode = "strict" | "normalized" | "contains" | "normalized-contains";
export type SearchOptions = { query?: string; mode?: MatchMode; provider?: string };
export type ProbeOptions = { concurrency: number; timeoutMs: number };
export type ProbeResult = {
  modelId: string;
  status: "ok" | "empty" | "http_error" | "invalid_response" | "timeout" | "network_error";
  elapsedMs: number;
  httpStatus: number;
  detail: string;
};
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
export const DEFAULT_OPTIONS: ProbeOptions = { concurrency: 2, timeoutMs: 20_000 };

export function validateOptions(options: ProbeOptions): void {
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1 || options.concurrency > 4) {
    throw new Error("并发数必须是 1–4 的整数");
  }
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 100 || options.timeoutMs > 120_000) {
    throw new Error("超时必须是 100–120000 毫秒的整数");
  }
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s._/-]+/g, "");
}

export function findModels(models: Model[], options: SearchOptions = {}): Model[] {
  const query = (options.query ?? "").trim().toLowerCase();
  const mode = options.mode ?? "strict";
  if (!["strict", "normalized", "contains", "normalized-contains"].includes(mode)) throw new Error("匹配模式无效");
  const normalized = mode === "normalized" || mode === "normalized-contains";
  const contains = mode === "contains" || mode === "normalized-contains";
  const needle = normalized ? normalize(query) : query;
  return models.filter((model) => {
    if (options.provider && model.provider.toLowerCase() !== options.provider.toLowerCase()) return false;
    if (!query) return true;
    if (!needle) return false;
    // Remove only the gateway provider prefix, preserving nested upstream namespaces.
    const shortId = model.id.includes("/") ? model.id.slice(model.id.indexOf("/") + 1) : model.id;
    const candidates = [model.id, shortId, model.name].filter(Boolean);
    return candidates.some((candidate) => {
      const value = normalized ? normalize(candidate) : candidate.toLowerCase();
      return contains ? value.includes(needle) : value === needle;
    });
  });
}

export async function loadModels(config: MagpieConfig, fetcher: Fetcher = fetch): Promise<Model[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetcher(config.baseUrl + "/models", {
      headers: config.headers, signal: controller.signal, redirect: "error",
    });
    if (!response.ok) throw new Error("读取模型目录失败：HTTP " + response.status);
    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.data)) throw new Error("模型目录响应格式无效");
    const models: Model[] = [];
    for (const item of payload.data) {
      if (!isRecord(item) || typeof item.id !== "string" || !item.id || models.some((m) => m.id === item.id)) continue;
      models.push({
        id: item.id,
        name: typeof item.name === "string" ? item.name : "",
        owner: typeof item.owned_by === "string" ? item.owned_by : "",
        provider: item.id.includes("/") ? item.id.slice(0, item.id.indexOf("/")) : "other",
      });
    }
    return models;
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith("读取模型目录失败：HTTP") || error.message === "模型目录响应格式无效")) throw error;
    throw new Error(controller.signal.aborted ? "读取模型目录超时" : "读取模型目录失败；请检查 Magpie 是否已启动");
  } finally { clearTimeout(timer); }
}

export async function probeModel(
  config: MagpieConfig, modelId: string, timeoutMs = DEFAULT_OPTIONS.timeoutMs, fetcher: Fetcher = fetch,
): Promise<ProbeResult> {
  validateOptions({ concurrency: 1, timeoutMs });
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let httpStatus = 0;
  const result = (status: ProbeResult["status"], detail: string): ProbeResult => ({
    modelId, status, elapsedMs: Date.now() - startedAt, httpStatus, detail,
  });
  try {
    const response = await fetcher(config.baseUrl + "/chat/completions", {
      method: "POST", headers: config.headers, signal: controller.signal, redirect: "error",
      body: JSON.stringify(probeRequest(modelId)),
    });
    httpStatus = response.status;
    if (!response.ok) {
      await response.body?.cancel();
      return result("http_error", "HTTP " + response.status);
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { return controller.signal.aborted ? result("timeout", "请求超时") : result("invalid_response", "响应不是有效 JSON"); }
    if (!isRecord(payload) || !Array.isArray(payload.choices) || !isRecord(payload.choices[0]) || !isRecord(payload.choices[0].message)) {
      return result("invalid_response", "响应缺少有效 choices/message");
    }
    const message = payload.choices[0].message;
    const text = [message.content, message.reasoning_content, message.reasoning].some((v) => typeof v === "string" && v.trim().length > 0);
    return text ? result("ok", "收到模型文本响应") : result("empty", "HTTP 成功但无文本；可能需要更多输出 token");
  } catch {
    return controller.signal.aborted ? result("timeout", "请求超时") : result("network_error", "连接失败；请检查 Magpie");
  } finally { clearTimeout(timer); }
}

export async function probeMany(
  config: MagpieConfig, modelIds: string[], options: ProbeOptions = DEFAULT_OPTIONS,
  fetcher: Fetcher = fetch, onResult: (result: ProbeResult) => void = () => {},
): Promise<ProbeResult[]> {
  validateOptions(options);
  const ids = [...new Set(modelIds)];
  const results: ProbeResult[] = new Array(ids.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < ids.length) {
      const index = next++;
      const item = await probeModel(config, ids[index], options.timeoutMs, fetcher);
      results[index] = item;
      onResult(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency, ids.length) }, () => worker()));
  return results;
}

