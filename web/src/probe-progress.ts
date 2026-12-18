import type { ProbeResult } from "../../src/contracts.ts";

export type ProbeBatch = {
  modelIds: string[];
  outcomes: Record<string, ProbeResult["status"]>;
  state: "running" | "complete" | "interrupted";
};
type Tone = "success" | "failure" | "pending";

export function createProbeBatch(modelIds: string[]): ProbeBatch {
  return { modelIds: [...modelIds], outcomes: {}, state: "running" };
}

export function recordProbeResult(batch: ProbeBatch, result: ProbeResult): ProbeBatch {
  return { ...batch, outcomes: { ...batch.outcomes, [result.modelId]: result.status } };
}

export function getProbeProgress(batch: ProbeBatch) {
  const tones: Tone[] = batch.modelIds.map((id) => {
    const status = Object.hasOwn(batch.outcomes, id) ? batch.outcomes[id] : undefined;
    return status === undefined ? "pending" : status === "ok" ? "success" : "failure";
  });
  const count = tones.length;
  const success = tones.filter((tone) => tone === "success").length;
  const failure = tones.filter((tone) => tone === "failure").length;
  const done = success + failure;
  const waiting = count - done;
  const aggregated = count > 24;
  const segments = aggregated
    ? ([{ tone: "success", weight: success }, { tone: "failure", weight: failure }, { tone: "pending", weight: waiting }] satisfies { tone: Tone; weight: number }[]).filter((segment) => segment.weight > 0)
    : tones.map((tone) => ({ tone, weight: 1 }));
  const label = batch.state === "interrupted" ? "探测中断" : batch.state === "complete" ? "探测完成" : done === 0 ? "等待结果" : "探测中";
  return { count, done, success, failure, waiting, aggregated, segments, label };
}
