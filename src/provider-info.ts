import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { isRecord, type MagpieConfig } from "./config.ts";
import type { Fetcher } from "./core.ts";
import type { Platform, ProviderInfo } from "./contracts.ts";

export type { Platform, ProviderInfo } from "./contracts.ts";

function origin(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol)) return url.origin;
  } catch { /* A provider may not have a web endpoint. */ }
}

// Never spread provider objects: they contain API keys and custom auth headers.
export function parseProviderInfo(document: unknown, ids: string[]): ProviderInfo[] {
  if (!isRecord(document) || !Array.isArray(document.providers)) return [];
  const result: ProviderInfo[] = [];
  for (const entry of document.providers) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !ids.includes(entry.id) || entry.id === "auto") continue;
    const preferred = typeof entry.baseAPI === "string" && ["chat", "responses", "anthropic", "gemini"].includes(entry.baseAPI) ? entry[entry.baseAPI] : undefined;
    const website = [preferred, entry.chat, entry.responses, entry.anthropic, entry.gemini].map(origin).find(Boolean);
    result.push({ id: entry.id, name: typeof entry.name === "string" && entry.name.trim() ? entry.name : entry.id, enabled: entry.off !== true, ...(website ? { website } : {}) });
  }
  return result;
}

// Only explicit page branding is evidence; model IDs and API dialects are not.
export function identifyPlatform(html: string): Platform | undefined {
  const head = html.split(/<\/head\s*>/i)[0];
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1].trim() ?? "";
  if (/^sub2api(?:\s*[-–|].*)?$/i.test(title)) return "sub2api";
  if (/^new[ -]?api(?:\s*[-–|].*)?$/i.test(title) || head.includes("newapi:theme:v1:mode")) return "new-api";
}

export async function detectPlatform(website: string, fetcher: Fetcher = fetch): Promise<Platform | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetcher(website + "/", { method: "GET", headers: { accept: "text/html" }, redirect: "error", signal: controller.signal });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html") || !response.body) {
      await response.body?.cancel(); return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    let bytes = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 131072) return;
        html += decoder.decode(chunk.value, { stream: true });
        if (/<\/head\s*>/i.test(html)) break;
      }
      return identifyPlatform(html);
    } finally { await reader.cancel(); }
  } catch { return; }
  finally { clearTimeout(timer); }
}

export async function loadProviderInfo(config: MagpieConfig, ids: string[]): Promise<ProviderInfo[]> {
  const gateway = new URL(config.baseUrl);
  // This is the local Magpie config, not metadata for an arbitrary remote gateway.
  if (!["localhost", "127.0.0.1", "[::1]"].includes(gateway.hostname) || gateway.port !== "3425") return [];
  let document: unknown;
  try { document = JSON.parse(await readFile(join(homedir(), ".config", "magpie", "providers.json"), "utf8")); }
  catch { return []; }
  return parseProviderInfo(document, ids);
}

export async function enrichProviderPlatforms(providers: ProviderInfo[], fetcher: Fetcher = fetch): Promise<ProviderInfo[]> {
  const websites = [...new Set(providers.map((provider) => provider.website).filter((value): value is string => Boolean(value)))];
  const platforms = new Map<string, Platform | undefined>();
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, websites.length) }, async () => {
    while (next < websites.length) {
      const website = websites[next++];
      platforms.set(website, await detectPlatform(website, fetcher));
    }
  }));
  return providers.map((provider) => {
    const platform = provider.website ? platforms.get(provider.website) : undefined;
    return platform ? { ...provider, platform } : provider;
  });
}
