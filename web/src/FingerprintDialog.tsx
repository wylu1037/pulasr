import { useEffect, useRef, useState, type RefObject } from "react";
import { IconClock as Clock, IconFingerprint as Fingerprint, IconFingerprintOff as FingerprintOff, IconInfoCircle as InfoCircle, IconStack2 as Stack } from "@tabler/icons-react";
import { fingerprintResultSchema, type FingerprintResult } from "../../src/contracts.ts";
import { readJsonResponse } from "./response-json";
import { FingerprintWave } from "./FingerprintWave";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

type Props = {
  modelId: string | null;
  running: string | null;
  disabled: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onRunningChange: (modelId: string | null) => void;
  onLog: (message: string) => void;
};

export function FingerprintDialog({ modelId, running, disabled, triggerRef, onClose, onRunningChange, onLog }: Props) {
  const [results, setResults] = useState<Record<string, FingerprintResult>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const pending = useRef(false);
  const result = modelId && Object.hasOwn(results, modelId) ? results[modelId] : undefined;
  const error = modelId && Object.hasOwn(errors, modelId) ? errors[modelId] : undefined;
  const checking = modelId !== null && running === modelId;
  const elapsedLabel = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0") + ":" + String(elapsedSeconds % 60).padStart(2, "0");

  useEffect(() => {
    if (startedAt === null || !checking) return;
    // Reopening or returning to a background tab catches up from the start time.
    const update = () => setElapsedSeconds(Math.floor((performance.now() - startedAt) / 1000));
    update();
    const timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, [startedAt, checking]);

  async function check() {
    if (!modelId || pending.current || running || disabled) return;
    const id = modelId;
    pending.current = true;
    setElapsedSeconds(0);
    setStartedAt(performance.now());
    onRunningChange(id);
    setErrors((previous) => ({ ...previous, [id]: "" }));
    onLog("开始指纹检查  " + id);
    try {
      const response = await fetch("/api/fingerprint", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelId: id }),
      });
      const next = await readJsonResponse(response, fingerprintResultSchema);
      if (next.modelId !== id) throw new Error("指纹检查返回的模型 ID 不匹配");
      setResults((previous) => ({ ...previous, [id]: next }));
      onLog("指纹检查完成  " + id + "  " + next.samples + "/3 有效样本  " + next.elapsedMs + " ms");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "指纹检查失败";
      setErrors((previous) => ({ ...previous, [id]: message }));
      onLog("指纹检查失败  " + id + "  " + message);
    } finally { pending.current = false; setStartedAt(null); onRunningChange(null); }
  }

  return <Dialog open={modelId !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="fingerprint-dialog" data-error={Boolean(error)} finalFocus={triggerRef}>
      <DialogHeader><DialogTitle>模型指纹检查</DialogTitle><DialogDescription className="fingerprint-model">{modelId}</DialogDescription></DialogHeader>
      <ScrollArea className="fingerprint-scroll" viewportLabel="指纹检查结果">
        <div className="fingerprint-content">
          {(!result || checking || error) && <p className="fingerprint-hint">发送 3 次采样请求，可能产生用量，最长等待 3 分钟。结果表示与参考库中模型的相似程度，不能作为模型身份的确定证明。</p>}
          {checking && <div className="fingerprint-pending">
            <FingerprintWave />
            <span className="sr-only" role="status">指纹检查中</span>
            <p className="fingerprint-elapsed" role="timer" aria-live="off">已检查 <span>{elapsedLabel}</span></p>
          </div>}
          {error && <Alert className="fingerprint-error">
            <span className="fingerprint-error-icon" aria-hidden="true"><FingerprintOff /></span>
            <AlertTitle>检查未完成</AlertTitle>
            <AlertDescription><ScrollArea className="fingerprint-error-scroll" horizontal viewportLabel="错误详情">
              <span className="fingerprint-error-message">{error}</span>
            </ScrollArea></AlertDescription>
          </Alert>}
          {result && !checking && !error && <div className="fingerprint-result">
            <dl className="fingerprint-meta">
              <div><dt><Stack aria-hidden="true" />有效样本</dt><dd>{result.samples}/3</dd></div>
              <div><dt><Clock aria-hidden="true" />耗时</dt><dd>{(result.elapsedMs / 1000).toFixed(1)} s</dd></div>
            </dl>
            {result.candidates.length > 0 ? <div className="fingerprint-distribution">
              <div className="fingerprint-ranking-heading"><span>候选模型</span><span>库内相对概率</span></div>
              <ol className="fingerprint-ranking" aria-label="候选模型及库内相对概率">{result.candidates.map((candidate, index) => <li key={candidate.model}>
                <span className="fingerprint-rank" aria-hidden="true">{index + 1}</span><span className="fingerprint-candidate">{candidate.name || candidate.model}</span>
                <span className="fingerprint-probability">{candidate.probability === null ? "—" : (candidate.probability * 100).toFixed(1) + "%"}</span>
                {candidate.probability !== null && <span className="fingerprint-probability-track" aria-hidden="true">
                  <span className="fingerprint-probability-fill" style={{ width: candidate.probability * 100 + "%" }} />
                </span>}
              </li>)}</ol>
              {result.candidates.some((candidate) => candidate.probability === null) && <p className="fingerprint-calibration-note">样本不足或参考库未校准，仅展示候选排名。</p>}
            </div> : <Empty className="fingerprint-empty"><EmptyHeader>
              <EmptyMedia className="fingerprint-empty-icon"><Fingerprint aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>暂无可评分的指纹</EmptyTitle>
              <EmptyDescription>本次样本未能生成候选排名，可重新检查。</EmptyDescription>
            </EmptyHeader></Empty>}
            <p className="fingerprint-result-note"><InfoCircle aria-hidden="true" /><span>概率仅表示与参考库的相似程度，不代表模型身份确认。</span></p>
          </div>}
        </div>
      </ScrollArea>
      <DialogFooter><Button className="fingerprint-submit" variant="primary" disabled={disabled || running !== null} onClick={check}>
        <Fingerprint data-icon="inline-start" />{checking ? "检查中" : result || error ? "重新检查" : "开始检查"}
      </Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
