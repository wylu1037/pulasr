import type { Model, ProbeResult } from "../../src/core.ts";

export type DisplayResult = ProbeResult | { status: "pending" };
export type ProviderGroup = { provider: string; models: Model[]; selected: Model };

export function shellQuote(value: string): string {
  return "'" + value.replaceAll("'", "'\"'\"'") + "'";
}

export function groupModels(models: Model[], selections: Record<string, string>): ProviderGroup[] {
  const grouped = new Map<string, Model[]>();
  for (const model of models) {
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

export function resultLabel(item?: DisplayResult): string {
  if (!item) return "未探测";
  const labels = {
    pending: "探测中", ok: "通", empty: "空响应", http_error: "不通",
    invalid_response: "响应异常", timeout: "超时", network_error: "不通",
  };
  return labels[item.status];
}
