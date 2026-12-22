import { useEffect, useRef, useState } from "react";
import { IconActivity as Activity, IconAdjustmentsHorizontal as Adjustments, IconCheck as Check, IconLayoutCards as LayoutCards, IconList as List, IconListDetails as ListDetails, IconCircle as Circle, IconRefresh as RefreshCw, IconSearch as Search, IconAlertTriangle as TriangleAlert, IconX as X } from "@tabler/icons-react";
import { Popover } from "@base-ui/react/popover";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { z } from "zod";
import { DEFAULT_OPTIONS, catalogSchema, providersSchema, refreshSchema, type Catalog, type MatchMode, type ProbeOptions, type ProviderInfo } from "../../src/contracts.ts";
import { ProviderCard } from "./ProviderCard";
import { FingerprintDialog } from "./FingerprintDialog";
import { ProbeSettings } from "./ProbeSettings";
import { ProbeProgress } from "./ProbeProgress";
import { createProbeBatch, getProbeProgress, recordProbeResult, type ProbeBatch } from "./probe-progress";
import { countProviderResults, groupModels, type DisplayResult } from "./provider-models";
import { readJsonResponse } from "./response-json";
import { parseProbeEvent } from "./probe-result";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

async function requestJson<T>(path: string, schema: z.ZodType<T>, init?: RequestInit) {
  const response = await fetch(path, init);
  return readJsonResponse(response, schema);
}

export function App() {
  const [catalog, setCatalog] = useState<Catalog>({ models: [], total: 0, providers: [] });
  const [providerInfo, setProviderInfo] = useState<ProviderInfo[]>([]);
  const [providerInfoLoading, setProviderInfoLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [normalized, setNormalized] = useState(true);
  const [contains, setContains] = useState(true);
  const [providerFilter, setProviderFilter] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<ProbeOptions>(DEFAULT_OPTIONS);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [fingerprintModel, setFingerprintModel] = useState<string | null>(null);
  const [fingerprinting, setFingerprinting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [notice, setNotice] = useState("");
  const [results, setResults] = useState<Record<string, DisplayResult>>({});
  const [batch, setBatch] = useState<ProbeBatch | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [logsOpen, setLogsOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const fingerprintTrigger = useRef<HTMLButtonElement>(null);
  const logPanel = useRef<HTMLDivElement>(null);
  const probing = useRef(false);
  const mode: MatchMode = normalized ? (contains ? "normalized-contains" : "normalized") : (contains ? "contains" : "strict");

  function log(message: string) {
    const line = new Date().toLocaleTimeString("zh-CN", { hour12: false }) + "  " + message;
    setLogs((previous) => [...previous.slice(-249), line]);
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const data = await requestJson("/api/models?" + new URLSearchParams({ q: query, match: mode }), catalogSchema, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setCatalog(data);
          setProviderFilter((previous) => data.providers.includes(previous) ? previous : "");
          setSearchError("");
        }
      } catch (cause) {
        if (!controller.signal.aborted) { setCatalog({ models: [], total: 0, providers: [] }); setSearchError(cause instanceof Error ? cause.message : "读取失败"); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, mode, revision]);

  useEffect(() => {
    const controller = new AbortController();
    setProviderInfoLoading(true);
    requestJson("/api/providers", providersSchema, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setProviderInfo(data.providers);
        setProviderInfoLoading(false);
        return requestJson("/api/providers?include=platform", providersSchema, { signal: controller.signal })
          .then((enriched) => { if (!controller.signal.aborted) setProviderInfo(enriched.providers); });
      })
      .catch(() => { /* Provider metadata is optional; model search remains available. */ })
      .finally(() => { if (!controller.signal.aborted) setProviderInfoLoading(false); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (logPanel.current) logPanel.current.scrollTop = logPanel.current.scrollHeight;
  }, [logs, logsOpen]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 1800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function refresh() {
    setLoading(true);
    try { await requestJson("/api/refresh", refreshSchema, { method: "POST" }); setBatch(null); setRevision((value) => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "刷新失败"); setLoading(false); }
  }

  async function copyText(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setNotice("已复制" + label); }
    catch { setError("复制失败，请选择内容后手动复制"); }
  }

  async function probe(ids: string[]) {
    if (probing.current || fingerprinting || !ids.length) return;
    probing.current = true; setBusy(true); setError(""); setBatch(createProbeBatch(ids));
    const received = new Set<string>();
    setResults((previous) => ({ ...previous, ...Object.fromEntries(ids.map((id) => [id, { status: "queued" as const }])) }));
    log("开始探测 " + ids.length + " 个模型");
    function receive(line: string) {
      if (!line.trim()) return;
      const result = parseProbeEvent(line);
      if (!ids.includes(result.modelId) || received.has(result.modelId)) throw new Error("探测返回了不匹配的模型 ID");
      if ("type" in result) {
        setResults((previous) => ({ ...previous, [result.modelId]: { status: "pending" } }));
        return;
      }
      received.add(result.modelId);
      setResults((previous) => ({ ...previous, [result.modelId]: result }));
      setBatch((previous) => previous && recordProbeResult(previous, result));
      log(result.status.toUpperCase() + "  " + result.modelId + "  " + result.elapsedMs + " ms  " + result.detail);
    }
    try {
      const response = await fetch("/api/probe", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ modelIds: ids, ...settings }),
      });
      if (!response.ok) await readJsonResponse(response);
      if (!response.body) throw new Error("没有收到探测结果");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      while (true) {
        const chunk = await reader.read();
        pending += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = pending.split("\n"); pending = lines.pop() ?? "";
        for (const line of lines) receive(line);
        if (chunk.done) break;
      }
      if (pending.trim()) receive(pending);
      if (received.size !== ids.length) throw new Error("连接中断，部分探测结果未收到");
      setBatch((previous) => previous && { ...previous, state: "complete" });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "探测失败";
      setError(message); log("ERROR  " + message);
      setBatch((previous) => previous && { ...previous, state: "interrupted" });
      setResults((previous) => {
        const next = { ...previous };
        for (const id of ids) if (!received.has(id)) next[id] = { modelId: id, status: "network_error", elapsedMs: 0, httpStatus: 0, detail: message };
        return next;
      });
    } finally { probing.current = false; setBusy(false); }
  }

  const metadata = new Map(providerInfo.map((provider) => [provider.id, provider]));
  const providerItems = [{ value: "", label: "全部服务商", loading: false }, ...catalog.providers.map((id) => {
    const name = metadata.get(id)?.name;
    const loading = providerInfoLoading && !metadata.has(id);
    return { value: id, label: loading ? "" : name || id, loading };
  })];
  const groups = groupModels(catalog.models, selections, providerFilter);
  const matchHint = normalized ? (contains ? "忽略分隔符，支持局部搜索" : "忽略分隔符，完整匹配") : (contains ? "保留分隔符，支持局部搜索" : "完整匹配模型名称或 ID");
  const progress = batch ? getProbeProgress(batch) : null;
  const { success, failure, waiting } = countProviderResults(groups, results);
  const occupied = busy || fingerprinting !== null;
  const canProbe = !occupied && !loading && groups.length > 0 && groups.length <= 100;

  return (
      <main className="provider-workspace">
        <h1 className="sr-only">模型搜索与探测</h1>
        <FieldGroup className="search-toolbar">
          <Field className="provider-filter"><FieldLabel className="sr-only" htmlFor="provider-filter">过滤服务商</FieldLabel>
            <Select items={providerItems} value={providerFilter} onValueChange={(value) => { if (value !== null) setProviderFilter(value); }}>
              <SelectTrigger id="provider-filter" aria-busy={providerInfoLoading}>
                {providerFilter && providerInfoLoading && !metadata.has(providerFilter) ? <Skeleton className="h-5 w-28 max-w-full" aria-label="正在读取服务商名称" /> : <SelectValue />}
              </SelectTrigger>
              <SelectContent aria-busy={providerInfoLoading}>{providerItems.map((item, index) => <SelectItem key={item.value} value={item.value} className="data-disabled:opacity-100" disabled={item.loading} aria-label={item.loading ? "正在读取服务商名称" : undefined}>
                {item.loading ? <Skeleton className="h-5" style={{ width: [112, 80, 128, 96, 104, 88][(index - 1) % 6] }} aria-hidden="true" /> : item.label}
              </SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field className="model-search">
            <FieldLabel className="sr-only" htmlFor="query">搜索模型</FieldLabel>
            <InputGroup>
              <InputGroupInput ref={searchInput} id="query" value={query} placeholder="搜索模型名称或 ID" onChange={(event) => { setLoading(true); setQuery(event.target.value); }} />
              <InputGroupAddon align="inline-end">
                {query && <InputGroupButton size="icon-xs" aria-label="清空模型搜索" onClick={() => { setLoading(true); setQuery(""); searchInput.current?.focus(); }}><X /></InputGroupButton>}
                <Popover.Root>
                  <Popover.Trigger render={<InputGroupButton size="icon-xs" className="match-trigger" aria-label={"匹配方式：" + matchHint} />}><Adjustments /></Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner align="end" sideOffset={8} collisionPadding={12} className="z-50">
                      <Popover.Popup className="match-popover">
                        <Popover.Title className="sr-only">搜索匹配方式</Popover.Title>
                        <div className="match-options">
                          <Field orientation="horizontal"><Switch id="normalize" size="sm" checked={normalized} onCheckedChange={(checked) => { setLoading(true); setNormalized(checked); }} aria-describedby="normalize-hint" /><FieldLabel htmlFor="normalize">归一化匹配</FieldLabel><span id="normalize-hint" className="sr-only">忽略空格、点、下划线、连字符和斜杠</span></Field>
                          <Field orientation="horizontal"><Switch id="contains" size="sm" checked={contains} onCheckedChange={(checked) => { setLoading(true); setContains(checked); }} aria-describedby="contains-hint" /><FieldLabel htmlFor="contains">包含匹配</FieldLabel><span id="contains-hint" className="sr-only">模型名称或 ID 包含搜索词即可</span></Field>
                        </div>
                        <Popover.Description className="match-hint">{matchHint}</Popover.Description>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </InputGroupAddon>
            </InputGroup>
          </Field>
          <Button variant="primary" size="lg" disabled={!canProbe} onClick={() => probe(groups.map((group) => group.selected.id))}><Activity data-icon="inline-start" />{busy ? "探测中" : "全部探测"}</Button>
        </FieldGroup>

        {(error || searchError) && <Alert variant="destructive"><TriangleAlert /><AlertTitle>操作未完成</AlertTitle><AlertDescription>{error || searchError}</AlertDescription></Alert>}
        <div className="result-toolbar">
          {batch && progress ? <ProbeProgress progress={progress} state={batch.state} /> : <p aria-live="polite">{loading ? "搜索中…" : groups.length + " 个服务商匹配"}</p>}
          <div className="result-tools"><div className="result-counts" role="group" aria-label={"当前筛选列表，可用 " + success + "，失败 " + failure + "，未探测、等待中或探测中 " + waiting}>
            <Tooltip><TooltipTrigger render={<span className="count-success" tabIndex={0} aria-label={"可用 " + success} />}><Check aria-hidden="true" />{success}</TooltipTrigger><TooltipContent>当前列表选中模型：可用</TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger render={<span className="count-failure" tabIndex={0} aria-label={"失败 " + failure} />}><X aria-hidden="true" />{failure}</TooltipTrigger><TooltipContent>当前列表选中模型：失败，含超时与异常</TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger render={<span className="count-waiting" tabIndex={0} aria-label={"未探测、等待中或探测中 " + waiting} />}><Circle aria-hidden="true" />{waiting}</TooltipTrigger><TooltipContent>当前列表选中模型：未探测、等待中或探测中</TooltipContent></Tooltip>
          </div>
            <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="刷新模型目录" onClick={refresh} disabled={occupied || loading} />}><RefreshCw /></TooltipTrigger><TooltipContent>刷新目录</TooltipContent></Tooltip>
            <ProbeSettings value={settings} disabled={occupied} onApply={setSettings} />
            {logs.length > 0 && <Dialog open={logsOpen} onOpenChange={setLogsOpen}>
              <Tooltip><TooltipTrigger render={<DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="运行记录" aria-expanded={logsOpen} />} />}>
                {logsOpen ? <X /> : <ListDetails />}
              </TooltipTrigger><TooltipContent>运行记录 · {logs.length} 条</TooltipContent></Tooltip>
              <DialogContent className="run-records-dialog" initialFocus={logPanel}>
                <DialogHeader><DialogTitle className="run-records-title">运行记录<span className="run-records-count" aria-label={logs.length + " 条记录"}>{logs.length}</span></DialogTitle><DialogDescription className="sr-only">{busy ? "探测中，日志持续更新" : "本次页面会话的探测日志"}</DialogDescription></DialogHeader>
                <ScrollArea className="log-scroll" viewportRef={logPanel} viewportLabel="运行记录">
                  <div className="probe-log" role="log">{logs.map((line, index) => <div key={index}>{line}</div>)}</div>
                </ScrollArea>
              </DialogContent>
            </Dialog>}
            <ToggleGroup className="view-switch" value={[view]} onValueChange={(values) => { const next = values[0]; if (next === "cards" || next === "list") setView(next); }} aria-label="展现方式">
              <Tooltip><TooltipTrigger render={<ToggleGroupItem value="cards" className="view-switch-item" aria-label="卡片视图" />}><LayoutCards aria-hidden="true" /></TooltipTrigger><TooltipContent>卡片视图</TooltipContent></Tooltip>
              <Tooltip><TooltipTrigger render={<ToggleGroupItem value="list" className="view-switch-item" aria-label="列表视图" />}><List aria-hidden="true" /></TooltipTrigger><TooltipContent>列表视图</TooltipContent></Tooltip>
            </ToggleGroup>
          </div>
        </div>
        <ScrollArea className="provider-scroll" data-view={view} viewportLabel="服务商列表">
          {groups.length > 0 && <div className="provider-columns" aria-hidden="true"><span /><span>服务商</span><span>当前模型</span><span>耗时</span><span>状态</span><span>操作</span></div>}
          <section className="provider-list" aria-label="匹配的服务商" aria-busy={loading}>
          {groups.map((group) => <ProviderCard key={group.provider} group={group} info={metadata.get(group.provider)} results={results} disabled={occupied || loading} fingerprinting={fingerprinting === group.selected.id} onSelect={(model) => setSelections((previous) => ({ ...previous, [model.provider]: model.id }))} onProbe={(id) => probe([id])} onFingerprint={(id, trigger) => { fingerprintTrigger.current = trigger; setFingerprintModel(id); }} onCopy={copyText} />)}
          {!groups.length && <Empty><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle>{loading ? "正在读取" : "没有匹配的服务商"}</EmptyTitle><EmptyDescription>{loading ? "" : "换个关键词，或选择全部服务商"}</EmptyDescription></EmptyHeader></Empty>}
          </section>
        </ScrollArea>
        <FingerprintDialog modelId={fingerprintModel} running={fingerprinting} disabled={busy || loading} triggerRef={fingerprintTrigger} onClose={() => setFingerprintModel(null)} onRunningChange={setFingerprinting} onLog={log} />
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{notice}</div>
        <AnimatePresence initial={false}>
          {notice && <m.div key="copy-notice" className="copy-notice" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{notice}</m.div>}
        </AnimatePresence>
      </main>
  );
}
