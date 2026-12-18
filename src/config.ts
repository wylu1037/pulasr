import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export type MagpieConfig = { baseUrl: string; headers: Record<string, string> };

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
  const provider = document.providers.magpie;
  if (provider.api && provider.api !== "openai-completions") {
    throw new Error("当前探测支持 Pi 的 openai-completions 接口，请核对 magpie provider 的 api");
  }
  if (typeof provider.baseUrl !== "string") throw new Error("magpie provider 缺少 baseUrl");
  let url: URL;
  try { url = new URL(provider.baseUrl); }
  catch { throw new Error("magpie baseUrl 格式无效"); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("magpie baseUrl 应为不含凭据、查询参数和片段的 HTTP(S) 地址");
  }
  const headers: Record<string, string> = {};
  if (typeof provider.apiKey === "string" && provider.apiKey && provider.authHeader !== false) {
    headers.authorization = "Bearer " + resolveValue(provider.apiKey);
  }
  if (isRecord(provider.headers)) {
    for (const name of Object.keys(provider.headers)) headers[name.toLowerCase()] = resolveValue(provider.headers[name]);
  }
  headers["content-type"] = "application/json";
  return { baseUrl: provider.baseUrl.replace(/\/+$/, ""), headers };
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

