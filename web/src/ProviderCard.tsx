import { useState } from "react";
import { IconActivity as Activity, IconCheck as Check, IconChevronRight as ChevronRight, IconCircle as Circle, IconBracketsAngle as Code, IconCopy as Copy, IconLoader2 as LoaderCircle, IconPencil as Pencil, IconPower as Power, IconTerminal2 as SquareTerminal, IconX as X } from "@tabler/icons-react";
import type { Model } from "../../src/core.ts";
import type { ProviderInfo } from "../../src/provider-info.ts";
import { probeRequest } from "../../src/probe-request.ts";
import { modelName, resultLabel, shellQuote, type DisplayResult, type ProviderGroup } from "./provider-models";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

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
  const [open, setOpen] = useState(false);
  const { selected } = group;
  const result = results[selected.id];
  const status = result?.status;
  const tone = !status || status === "pending" ? "neutral" : status === "ok" ? "success" : "failure";
  const StatusIcon = status === "ok" ? Check : status === "pending" ? LoaderCircle : !status ? Circle : X;
  const name = info?.name || group.provider;
  const command = "node src/cli.ts probe " + shellQuote(selected.id);

  return (
    <article className="provider-card" aria-label={name}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="provider-row">
          <CollapsibleTrigger render={<Button variant="ghost" size="icon-sm" />} aria-label={(open ? "收起 " : "展开 ") + group.provider + " 的模型"}>
            <ChevronRight className={cn("expand-icon", open && "is-open")} />
          </CollapsibleTrigger>
          <div className="provider-info">
            <h2>{name}</h2>
            <span className="model-tag">{modelName(selected)}</span>
            {(info?.website || info?.platform) && <div className="provider-meta">
              {info.website && <Tooltip><TooltipTrigger render={<a className="provider-website" href={info.website} target="_blank" rel="noreferrer" />} aria-label={"打开 " + info.website}>{new URL(info.website).host}</TooltipTrigger><TooltipContent>{info.website}</TooltipContent></Tooltip>}
              {info.platform && <Badge variant={info.platform === "new-api" ? "platformNewApi" : "platformSub2Api"}>{info.platform}</Badge>}
            </div>}
            <p className="model-count">{group.models.length} 个匹配模型</p>
          </div>
          <div className="probe-outcome">
            <span className="latency">{result && "elapsedMs" in result && result.elapsedMs > 0 ? <>{result.elapsedMs.toLocaleString()}<small>ms</small></> : "—"}</span>
            <Dialog>
              <DialogTrigger render={<Button variant="outline" size="sm" />} data-tone={tone} aria-label={group.provider + "：" + resultLabel(result) + "，查看详情"}>
                <StatusIcon data-icon="inline-start" className={status === "pending" ? "animate-spin" : undefined} />{resultLabel(result)}
              </DialogTrigger>
              <DialogContent><DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription>{selected.id}</DialogDescription></DialogHeader>
                <dl className="result-detail"><div><dt>状态</dt><dd>{resultLabel(result)}</dd></div>{result && "detail" in result && <><div><dt>结果</dt><dd>{result.detail}</dd></div><div><dt>耗时</dt><dd>{result.elapsedMs} ms</dd></div><div><dt>HTTP</dt><dd>{result.httpStatus || "—"}</dd></div></>}</dl>
              </DialogContent>
            </Dialog>
          </div>
          <div className="provider-actions">
            <Tooltip><TooltipTrigger render={<span className="unavailable-action" tabIndex={0} aria-label="编辑服务商：请在 Magpie 中操作" />}><Button variant="outline" size="icon-sm" disabled aria-label="编辑服务商"><Pencil /></Button></TooltipTrigger><TooltipContent>编辑服务商需在 Magpie 中操作</TooltipContent></Tooltip>
            <Dialog>
              <DialogTrigger render={<Button variant="terminal" size="icon-sm" />} aria-label={"查看 " + selected.id + " 的终端命令"}><SquareTerminal /></DialogTrigger>
              <DialogContent><DialogHeader><DialogTitle>终端探测</DialogTitle><DialogDescription>在工具项目目录执行</DialogDescription></DialogHeader><pre className="request-code">{command}</pre><Button variant="outline" onClick={() => onCopy(command, "命令")}><Copy data-icon="inline-start" />复制命令</Button></DialogContent>
            </Dialog>
            <Dialog>
              <DialogTrigger render={<Button variant="outline" size="icon-sm" />} aria-label={"查看 " + selected.id + " 的请求"}><Code /></DialogTrigger>
              <DialogContent><DialogHeader><DialogTitle>探测请求</DialogTitle><DialogDescription>POST /chat/completions</DialogDescription></DialogHeader><ScrollArea className="request-scroll" viewportLabel="探测请求内容"><pre className="request-code">{JSON.stringify(probeRequest(selected.id), null, 2)}</pre></ScrollArea><Button variant="outline" onClick={() => onCopy(selected.id, "模型 ID")}><Copy data-icon="inline-start" />复制模型 ID</Button></DialogContent>
            </Dialog>
            <Tooltip><TooltipTrigger render={<Button variant="outline" size="icon-sm" disabled={disabled} onClick={() => onProbe(selected.id)} aria-label={"探测 " + selected.id} />}><Activity /></TooltipTrigger><TooltipContent>探测</TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger render={<span className="unavailable-action" tabIndex={0} aria-label="启停服务商：请在 Magpie 中操作" />}><Button variant="outline" size="icon-sm" disabled aria-label="启停服务商"><Power /></Button></TooltipTrigger><TooltipContent>{info ? (info.enabled ? "已启用；" : "已停用；") : ""}启停需在 Magpie 中操作</TooltipContent></Tooltip>
          </div>
        </div>
        <CollapsibleContent>
          <ScrollArea className="model-options-scroll" viewportLabel={group.provider + " 的匹配模型"}>
            <RadioGroup value={selected.id} onValueChange={(value) => { const model = group.models.find((item) => item.id === value); if (model) onSelect(model); }} disabled={disabled} aria-label={group.provider + " 选择探测模型"}>
              {group.models.map((model) => <label className={cn("model-option", selected.id === model.id && "selected")} key={model.id}>
                <RadioGroupItem value={model.id} /><span className="option-name">{modelName(model)}</span><span className="option-result">{results[model.id] ? resultLabel(results[model.id]) : ""}</span>{selected.id === model.id && <Check aria-hidden="true" />}
              </label>)}
            </RadioGroup>
          </ScrollArea>
        </CollapsibleContent>
      </Collapsible>
    </article>
  );
}
