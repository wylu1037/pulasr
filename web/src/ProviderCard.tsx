import { useEffect, useRef } from "react";
import * as m from "motion/react-m";
import { IconActivity as Activity, IconCheck as Check, IconBracketsAngle as Code, IconCopy as Copy, IconLoader2 as LoaderCircle, IconPencil as Pencil, IconPower as Power, IconTerminal2 as SquareTerminal, IconX as X } from "@tabler/icons-react";
import type { Model } from "../../src/core.ts";
import type { ProviderInfo } from "../../src/provider-info.ts";
import { probeRequest } from "../../src/probe-request.ts";
import { modelName, resultLabel, shellQuote, type DisplayResult, type ProviderGroup } from "./provider-models";
import { modelBrand } from "./model-brand";
import { celebrateProbe } from "./probe-celebration";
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

type Props = {
  group: ProviderGroup;
  info?: ProviderInfo;
  results: Record<string, DisplayResult>;
  disabled: boolean;
  onSelect: (model: Model) => void;
  onProbe: (id: string) => void;
  onCopy: (value: string, label: string) => void;
};

export function ProviderCard({ group, info, results, disabled, onSelect, onProbe, onCopy }: Props) {
  const { selected } = group;
  const brand = modelBrand(selected);
  const logo = brand ? modelLogos[brand] : undefined;
  const result = results[selected.id];
  const status = result?.status;
  const tone = !status || status === "pending" ? "neutral" : status === "ok" ? "success" : "failure";
  const StatusIcon = status === "ok" ? Check : status === "pending" ? LoaderCircle : X;
  const name = info?.name || group.provider;
  const multipleModels = group.models.length > 1;
  const command = "node src/cli.ts probe " + shellQuote(selected.id);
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
    <m.article className="provider-card" aria-label={name} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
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
              <DialogTrigger render={<Button variant="outline" size="sm" />} data-tone={tone} aria-label={group.provider + "：" + resultLabel(result) + "，查看详情"}>
                <StatusIcon data-icon="inline-start" className={status === "pending" ? "animate-spin" : undefined} />{resultLabel(result)}
              </DialogTrigger>
              </span>
              <DialogContent><DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>{selected.id}</DialogDescription></DialogHeader>
                <dl className="result-detail"><div><dt>状态</dt><dd>{resultLabel(result)}</dd></div>{result && "detail" in result && <><div><dt>结果</dt><dd>{result.detail}</dd></div><div><dt>耗时</dt><dd>{result.elapsedMs} ms</dd></div><div><dt>HTTP</dt><dd>{result.httpStatus || "—"}</dd></div></>}</dl>
              </DialogContent>
            </Dialog>
          </div>}
          <div className="provider-actions">
            <Tooltip><TooltipTrigger render={<span className="unavailable-action" tabIndex={0} aria-label="编辑服务商：请在 Magpie 中操作" />}><Button variant="outline" size="icon-sm" disabled aria-label="编辑服务商"><Pencil /></Button></TooltipTrigger><TooltipContent>编辑服务商需在 Magpie 中操作</TooltipContent></Tooltip>
            <Dialog>
              <DialogTrigger render={<Button variant="outline" size="icon-sm" />} aria-label={"查看 " + selected.id + " 的终端命令"}><SquareTerminal /></DialogTrigger>
              <DialogContent><DialogHeader><DialogTitle>终端探测</DialogTitle><DialogDescription>在工具项目目录执行</DialogDescription></DialogHeader><pre className="request-code">{command}</pre><Button variant="outline" onClick={() => onCopy(command, "命令")}><Copy data-icon="inline-start" />复制命令</Button></DialogContent>
            </Dialog>
            <Dialog>
              <DialogTrigger render={<Button variant="outline" size="icon-sm" />} aria-label={"查看 " + selected.id + " 的请求"}><Code /></DialogTrigger>
              <DialogContent><DialogHeader><DialogTitle>探测请求</DialogTitle><DialogDescription>探测输入；实际协议和请求参数按 Pi 模型配置生成</DialogDescription></DialogHeader><ScrollArea className="request-scroll" viewportLabel="探测请求内容"><pre className="request-code">{JSON.stringify(probeRequest(selected.id), null, 2)}</pre></ScrollArea><Button variant="outline" onClick={() => onCopy(selected.id, "模型 ID")}><Copy data-icon="inline-start" />复制模型 ID</Button></DialogContent>
            </Dialog>
            <Tooltip><TooltipTrigger render={<Button variant="outline" size="icon-sm" className="probe-action" disabled={disabled} onClick={() => onProbe(selected.id)} aria-label={"探测 " + selected.id} />}><Activity /></TooltipTrigger><TooltipContent>探测</TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger render={<span className="unavailable-action" tabIndex={0} aria-label="启停服务商：请在 Magpie 中操作" />}><Button variant="outline" size="icon-sm" disabled aria-label="启停服务商"><Power /></Button></TooltipTrigger><TooltipContent>{info ? (info.enabled ? "已启用；" : "已停用；") : ""}启停需在 Magpie 中操作</TooltipContent></Tooltip>
          </div>
          </div>
        </div>
    </m.article>
  );
}
