import { useEffect, useRef } from "react";
import * as m from "motion/react-m";
import { IconActivity as Activity, IconAlertTriangle as AlertTriangle, IconCheck as Check, IconClock as Clock, IconBracketsAngle as Code, IconCopy as Copy, IconFingerprint as Fingerprint, IconInfoCircle as InfoCircle, IconLoader2 as LoaderCircle, IconServer as Server, IconX as X } from "@tabler/icons-react";
import type { Model } from "../../src/core.ts";
import type { ProviderInfo } from "../../src/provider-info.ts";
import { probeRequest } from "../../src/probe-request.ts";
import { modelName, resultLabel, type DisplayResult, type ProviderGroup } from "./provider-models";
import { modelBrand } from "./model-brand";
import { celebrateProbe } from "./probe-celebration";
import { FingerprintWave } from "./FingerprintWave";
import openaiLogo from "./assets/model-logos/openai.svg";
import claudeLogo from "./assets/model-logos/claude-color.svg";
import geminiLogo from "./assets/model-logos/gemini-color.svg";
import deepseekLogo from "./assets/model-logos/deepseek-color.svg";
import glmLogo from "./assets/model-logos/zai.svg";
import museLogo from "./assets/model-logos/muse-color.svg";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const modelLogos = {
  openai: { src: openaiLogo, label: "ChatGPT / OpenAI" },
  claude: { src: claudeLogo, label: "Claude" },
  gemini: { src: geminiLogo, label: "Gemini" },
  deepseek: { src: deepseekLogo, label: "DeepSeek" },
  glm: { src: glmLogo, label: "GLM / Z.ai" },
  muse: { src: museLogo, label: "Muse / Meta" },
};

const probeResultPresentation = {
  ok: { title: "连接可用", tone: "success", icon: Check },
  http_error: { title: "请求失败", tone: "error", icon: X },
  timeout: { title: "请求超时", tone: "warning", icon: Clock },
  network_error: { title: "连接未完成", tone: "error", icon: X },
  empty: { title: "未收到有效内容", tone: "warning", icon: AlertTriangle },
  invalid_response: { title: "响应异常", tone: "warning", icon: AlertTriangle },
  pending: { title: "正在探测", tone: "active", icon: Activity },
  queued: { title: "等待开始", tone: "neutral", icon: Clock },
};

function ProbeResultDetails({ result }: { result: DisplayResult }) {
  const { title, tone, icon: Icon } = probeResultPresentation[result.status];
  const detail = "detail" in result ? result.detail : result.status === "pending"
    ? "正在请求模型，结果返回后自动更新。" : "等待并发名额，尚未发起请求。";

  return (
    <ScrollArea className="probe-result-scroll" viewportLabel="探测结果详情">
      <dl className="probe-result-fields">
        <div><dt><Activity aria-hidden="true" />探测状态</dt><dd><Badge className="probe-result-status" data-tone={tone} role="status"><Icon aria-hidden="true" />{title}</Badge></dd></div>
        {"elapsedMs" in result && <>
        <div><dt><Clock aria-hidden="true" />耗时</dt><dd><span className="probe-result-value">{result.elapsedMs.toLocaleString("en-US")}</span><span className="probe-result-unit">ms</span></dd></div>
        <div><dt><Server aria-hidden="true" />HTTP</dt><dd>{result.httpStatus
          ? <span className="probe-result-value">{result.httpStatus}</span>
          : <span className="probe-result-missing">未收到</span>}</dd></div>
        </>}
      </dl>
      {detail.trim() !== title && <div className="probe-result-explanation"><InfoCircle aria-hidden="true" /><p className="probe-result-message">{detail}</p></div>}
    </ScrollArea>
  );
}

type Props = {
  group: ProviderGroup;
  info?: ProviderInfo;
  results: Record<string, DisplayResult>;
  disabled: boolean;
  fingerprinting: boolean;
  onSelect: (model: Model) => void;
  onProbe: (id: string) => void;
  onFingerprint: (id: string, trigger: HTMLButtonElement) => void;
  onCopy: (value: string, label: string) => void;
};

export function ProviderCard({ group, info, results, disabled, fingerprinting, onSelect, onProbe, onFingerprint, onCopy }: Props) {
  const { selected } = group;
  const brand = modelBrand(selected);
  const logo = brand ? modelLogos[brand] : undefined;
  const result = results[selected.id];
  const status = result?.status;
  const tone = !status || status === "queued" || status === "pending" ? "neutral" : status === "ok" ? "success" : "failure";
  const StatusIcon = status === "ok" ? Check : status === "pending" ? LoaderCircle : status === "queued" ? Clock : X;
  const name = info?.name || group.provider;
  const multipleModels = group.models.length > 1;
  const statusBadge = useRef<HTMLSpanElement>(null);
  const previousProbe = useRef({ modelId: selected.id, result });

  useEffect(() => {
    const previous = previousProbe.current;
    previousProbe.current = { modelId: selected.id, result };
    // Celebrate a newly received success, never a stored result shown by filtering or selection.
    if (previous.modelId === selected.id && previous.result !== result && result?.status === "ok" && statusBadge.current) {
      return celebrateProbe(statusBadge.current);
    }
  }, [selected.id, result]);

  return (
    <m.article className="provider-card" data-probing={status === "pending"} aria-label={name} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        {status === "pending" && <svg className="probe-card-edge" aria-hidden="true" focusable="false">
          <rect className="probe-card-edge-tail" x="1" y="1" width="calc(100% - 2px)" height="calc(100% - 2px)" rx="10" pathLength="100" />
          <rect x="1" y="1" width="calc(100% - 2px)" height="calc(100% - 2px)" rx="10" pathLength="100" />
        </svg>}
        <div className="provider-row">
          <div className="provider-summary">
          <span className="model-logo" aria-hidden={logo ? undefined : true}>
            {logo && <img src={logo.src} alt={logo.label + " Logo"} width={32} height={32} draggable={false} />}
          </span>
          <div className="provider-info">
            <div className="provider-identity">
              <h2>{name}</h2>
              {info?.platform && <Badge variant={info.platform === "new-api" ? "platformNewApi" : "platformSub2Api"}>{info.platform}</Badge>}
              {info?.website && <Tooltip><TooltipTrigger render={<a className="provider-website" href={info.website} target="_blank" rel="noreferrer" />} aria-label={"打开 " + info.website}>{new URL(info.website).host}</TooltipTrigger><TooltipContent>{info.website}</TooltipContent></Tooltip>}
            </div>
            <div className="provider-model">
              {multipleModels ? <Select value={selected.id} items={group.models.map((model) => ({ value: model.id, label: modelName(model) }))} disabled={disabled} onValueChange={(value) => { const model = group.models.find((item) => item.id === value); if (model) onSelect(model); }}>
                <SelectTrigger size="sm" className="model-selector" aria-label={group.provider + " 选择探测模型，共 " + group.models.length + " 个，当前 " + modelName(selected)}>
                  <SelectValue className="model-tag" /><span className="model-selector-count" aria-hidden="true">{group.models.length}</span>
                </SelectTrigger>
                <SelectContent align="start" className="model-select-menu">
                  {group.models.map((model) => <SelectItem className="model-select-option" key={model.id} value={model.id} label={modelName(model)}>
                    <span className="option-name">{modelName(model)}</span>{results[model.id] && <span className="option-result">{resultLabel(results[model.id])}</span>}
                  </SelectItem>)}
                </SelectContent>
              </Select> : <span className="model-tag">{modelName(selected)}</span>}
            </div>
          </div>
          </div>
          <div className="provider-controls">
          {result && <div className="probe-outcome">
            {"elapsedMs" in result && result.elapsedMs > 0 && <span className="latency">{result.elapsedMs.toLocaleString()}<small>ms</small></span>}
            <Dialog>
              <span className="probe-status" ref={statusBadge}>
              <DialogTrigger render={<Button variant="outline" size="sm" />} data-tone={tone} data-waiting={status === "queued" || status === "pending"} aria-label={group.provider + "：" + resultLabel(result) + "，查看详情"}>
                {(status === "pending" || status === "queued") && <span className="probe-status-dot" data-active={status === "pending"} aria-hidden="true" />}
                <StatusIcon data-icon="inline-start" className={status === "pending" ? "animate-spin" : undefined} />
                <span className="probe-status-label" data-probing={status === "pending"}>{resultLabel(result)}</span>
              </DialogTrigger>
              </span>
              <DialogContent className="probe-result-dialog"><DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>{selected.id}</DialogDescription></DialogHeader>
                <ProbeResultDetails result={result} />
              </DialogContent>
            </Dialog>
          </div>}
          <div className="provider-actions">
            <Tooltip><TooltipTrigger render={<Button variant="outline" size="icon-sm" disabled={disabled && !fingerprinting} onClick={(event) => onFingerprint(selected.id, event.currentTarget)} aria-label={"检查 " + selected.id + " 的模型指纹"} aria-haspopup="dialog" />}>
              {fingerprinting ? <FingerprintWave compact /> : <Fingerprint />}
            </TooltipTrigger><TooltipContent>{fingerprinting ? "指纹检查中，查看进度" : "模型指纹检查"}</TooltipContent></Tooltip>
            <Dialog>
              <DialogTrigger render={<Button variant="outline" size="icon-sm" />} aria-label={"查看 " + selected.id + " 的请求"}><Code /></DialogTrigger>
              <DialogContent><DialogHeader><DialogTitle>探测请求</DialogTitle><DialogDescription>探测输入；实际协议和请求参数按 Pi 模型配置生成</DialogDescription></DialogHeader><ScrollArea className="request-scroll" viewportLabel="探测请求内容"><pre className="request-code">{JSON.stringify(probeRequest(selected.id), null, 2)}</pre></ScrollArea><Button variant="outline" onClick={() => onCopy(selected.id, "模型 ID")}><Copy data-icon="inline-start" />复制模型 ID</Button></DialogContent>
            </Dialog>
            <Tooltip><TooltipTrigger render={<Button variant="outline" size="icon-sm" className="probe-action" disabled={disabled} onClick={() => onProbe(selected.id)} aria-label={"探测 " + selected.id} />}><Activity /></TooltipTrigger><TooltipContent>探测</TooltipContent></Tooltip>
          </div>
          </div>
        </div>
    </m.article>
  );
}
