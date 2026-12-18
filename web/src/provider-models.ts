import type { Model, ProbeResult } from "../../src/core.ts";

export type DisplayResult = ProbeResult | { status: "pending" };
export type ProviderGroup = { provider: string; models: Model[]; selected: Model };

export function shellQuote(value: string): string {
  return "'" + value.replaceAll("'", "'\"'\"'") + "'";
}

export function groupModels(models: Model[], selections: Record<string, string>, provider = ""): ProviderGroup[] {
  const grouped = new Map<string, Model[]>();
  for (const model of models) {
    if (provider && model.provider !== provider) continue;
    const group = grouped.get(model.provider) ?? [];
    group.push(model);
    grouped.set(model.provider, group);
  }
  return [...grouped].map(([provider, available]) => ({
    provider, models: available,
    selected: available.find((model) => model.id === selections[provider]) ?? available[0],
  }));
}

export function modelName(model: Model): string {
  return model.name || (model.id.includes("/") ? model.id.slice(model.id.indexOf("/") + 1) : model.id);
}

export function countProviderResults(groups: ProviderGroup[], results: Record<string, DisplayResult>) {
  const counts = { success: 0, failure: 0, waiting: 0 };
  for (const group of groups) {
    const status = results[group.selected.id]?.status;
    if (status === "ok") counts.success++;
    else if (!status || status === "pending") counts.waiting++;
    else counts.failure++;
  }
  return counts;
}

export function resultLabel(item?: DisplayResult): string {
  if (!item) return "未探测";
  const labels = {
    pending: "探测中", ok: "通", empty: "空响应", http_error: "不通",
    invalid_response: "响应异常", timeout: "超时", network_error: "不通",
  };
  return labels[item.status];
}
