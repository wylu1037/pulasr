import type { ProbeBatch, getProbeProgress } from "./probe-progress";
import { Progress } from "@/components/ui/progress";

type Props = { progress: ReturnType<typeof getProbeProgress>; state: ProbeBatch["state"] };

export function ProbeProgress({ progress, state }: Props) {
  const { label, done, count, success, failure, waiting, aggregated, segments } = progress;
  const description = label + "，已收到 " + done + " / " + count + " 项结果，可用 " + success + "，失败 " + failure + "，未收到 " + waiting;
  return (
    <div className="probe-progress" data-state={state}>
      <div className="probe-progress-label" role="status" aria-live="polite" aria-atomic="true">
        <span className="probe-progress-dot" aria-hidden="true" />
        <span aria-hidden="true">{label}</span>
        <span className="probe-progress-count" aria-hidden="true">{done} / {count}</span>
        <span className="sr-only">{description}</span>
      </div>
      <Progress
        className="probe-progress-bar"
        style={{ width: aggregated ? 176 : Math.min(176, count * 11) }}
        data-aggregated={aggregated || undefined}
        value={done} max={count} segments={segments}
        aria-label="本轮探测完成进度" aria-valuetext={description}
      />
    </div>
  );
}
