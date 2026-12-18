import { useEffect, useRef, useState } from "react";
import { IconActivity as Activity, IconCheck as Check, IconChevronDown as ChevronDown, IconCircle as Circle, IconRefresh as RefreshCw, IconSearch as Search, IconAdjustmentsHorizontal as Settings2, IconAlertTriangle as TriangleAlert, IconX as X } from "@tabler/icons-react";
import type { MatchMode, Model, ProbeResult } from "../../src/core.ts";
import type { ProviderInfo } from "../../src/provider-info.ts";
import { ProviderCard } from "./ProviderCard";
import { groupModels, type DisplayResult } from "./provider-models";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Catalog = { models: Model[]; total: number; providers: string[] };
const concurrencyItems = ["1", "2", "3", "4"].map((value) => ({ value, label: value }));

async function requestJson(path: string, init?: RequestInit) {
  const response = await fetch(path, init);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "请求失败");
  return body;
}

export function App() {
  const [catalog, setCatalog] = useState<Catalog>({ models: [], total: 0, providers: [] });
  const [providerInfo, setProviderInfo] = useState<ProviderInfo[]>([]);
  const [query, setQuery] = useState("");
  const [normalized, setNormalized] = useState(false);
  const [contains, setContains] = useState(false);
  const [providerFilter, setProviderFilter] = useState("");
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [concurrency, setConcurrency] = useState("2");
  const [timeout, setTimeoutValue] = useState("20");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [notice, setNotice] = useState("");
  const [results, setResults] = useState<Record<string, DisplayResult>>({});
  const [batch, setBatch] = useState({ count: 0, done: 0 });
  const [logs, setLogs] = useState<string[]>([]);
  const [logsOpen, setLogsOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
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
        const data: Catalog = await requestJson("/api/models?" + new URLSearchParams({ q: query, match: mode }), { signal: controller.signal });
        if (!controller.signal.aborted) { setCatalog(data); setSearchError(""); }
      } catch (cause) {
        if (!controller.signal.aborted) { setCatalog({ models: [], total: 0, providers: [] }); setSearchError(cause instanceof Error ? cause.message : "读取失败"); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, mode, revision]);

  useEffect(() => {
    const controller = new AbortController();
    setProviderInfo([]);
    requestJson("/api/providers", { signal: controller.signal })
      .then((data: { providers: ProviderInfo[] }) => { if (!controller.signal.aborted) setProviderInfo(data.providers); })
      .catch(() => { /* Provider metadata is optional; model search remains available. */ });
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
    try { await requestJson("/api/refresh", { method: "POST" }); setRevision((value) => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "刷新失败"); setLoading(false); }
  }

  async function copyText(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setNotice("已复制" + label); }
    catch { setError("复制失败，请选择内容后手动复制"); }
  }

  async function probe(ids: string[]) {
    if (probing.current || !ids.length) return;
    const timeoutMs = Number(timeout) * 1000;
    const workers = Number(concurrency);
    if (!Number.isInteger(workers) || workers < 1 || workers > 4 || !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000) {
      setError("并发需为 1–4，超时需为 1–120 秒"); return;
    }
    probing.current = true; setBusy(true); setError(""); setBatch({ count: ids.length, done: 0 });
    const received = new Set<string>();
    setResults((previous) => ({ ...previous, ...Object.fromEntries(ids.map((id) => [id, { status: "pending" as const }])) }));
    log("开始探测 " + ids.length + " 个模型");
    function receive(line: string) {
      if (!line.trim()) return;
      const result: ProbeResult = JSON.parse(line);
      if (!ids.includes(result.modelId) || received.has(result.modelId)) throw new Error("探测返回了不匹配的模型 ID");
      received.add(result.modelId);
      setResults((previous) => ({ ...previous, [result.modelId]: result }));
      setBatch((previous) => ({ ...previous, done: previous.done + 1 }));
      log(result.status.toUpperCase() + "  " + result.modelId + "  " + result.elapsedMs + " ms  " + result.detail);
    }
    try {
      const response = await fetch("/api/probe", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ modelIds: ids, timeoutMs, concurrency: workers }),
      });
      if (!response.ok) throw new Error((await response.json()).error || "探测失败");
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
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "探测失败";
      setError(message); log("ERROR  " + message);
      setResults((previous) => {
        const next = { ...previous };
        for (const id of ids) if (!received.has(id)) next[id] = { modelId: id, status: "network_error", elapsedMs: 0, httpStatus: 0, detail: message };
        return next;
      });
    } finally { probing.current = false; setBusy(false); }
  }

  const filter = providerFilter.trim().toLowerCase();
  const metadata = new Map(providerInfo.map((provider) => [provider.id, provider]));
  const groups = groupModels(catalog.models, selections).filter((group) => {
    const info = metadata.get(group.provider);
    return [group.provider, info?.name, info?.website, info?.platform].some((value) => value?.toLowerCase().includes(filter));
  });
  const selectedResults = groups.map((group) => results[group.selected.id]);
  const success = selectedResults.filter((item) => item?.status === "ok").length;
  const failure = selectedResults.filter((item) => item && item.status !== "pending" && item.status !== "ok").length;
  const waiting = groups.length - success - failure;
  const canProbe = !busy && !loading && groups.length > 0 && groups.length <= 100;

  return (
    <ScrollArea className="h-dvh" viewportLabel="模型探测">
      <main className="provider-workspace">
        <h1 className="sr-only">模型搜索与探测</h1>
        <FieldGroup className="search-toolbar">
          <Field className="provider-filter"><FieldLabel className="sr-only" htmlFor="provider-filter">过滤服务商</FieldLabel><Input id="provider-filter" value={providerFilter} placeholder="过滤服务商" onChange={(event) => setProviderFilter(event.target.value)} /></Field>
          <Field className="model-search"><FieldLabel className="sr-only" htmlFor="query">搜索模型</FieldLabel><InputGroup><InputGroupInput ref={searchInput} id="query" value={query} placeholder="搜索模型名称或 ID" onChange={(event) => { setLoading(true); setQuery(event.target.value); }} />{query && <InputGroupAddon align="inline-end"><InputGroupButton size="icon-xs" aria-label="清空模型搜索" onClick={() => { setLoading(true); setQuery(""); searchInput.current?.focus(); }}><X /></InputGroupButton></InputGroupAddon>}</InputGroup></Field>
          <Button variant="primary" size="lg" disabled={!canProbe} onClick={() => probe(groups.map((group) => group.selected.id))}><Activity data-icon="inline-start" />{busy ? "探测 " + batch.done + "/" + batch.count : "全部探测"}</Button>
        </FieldGroup>

        <FieldGroup className="match-options">
          <Field orientation="horizontal"><Switch id="normalize" checked={normalized} onCheckedChange={(checked) => { setLoading(true); setNormalized(checked); }} aria-describedby="normalize-hint" /><FieldLabel htmlFor="normalize">归一化匹配</FieldLabel><p id="normalize-hint" className="match-hint">忽略分隔符与空格差异</p></Field>
          <Field orientation="horizontal"><Switch id="contains" checked={contains} onCheckedChange={(checked) => { setLoading(true); setContains(checked); }} aria-describedby="contains-hint" /><FieldLabel htmlFor="contains">包含匹配</FieldLabel><p id="contains-hint" className="match-hint">模型名称包含搜索词即可</p></Field>
        </FieldGroup>

        {(error || searchError) && <Alert variant="destructive"><TriangleAlert /><AlertTitle>操作未完成</AlertTitle><AlertDescription>{error || searchError}</AlertDescription></Alert>}
        <div className="result-toolbar">
          <p aria-live="polite">{loading ? "搜索中…" : groups.length + " 个服务商匹配"}</p>
          <div className="result-tools"><div className="result-counts" aria-label={"通 " + success + "，不通 " + failure + "，待探测 " + waiting}><span className="count-success"><Check aria-hidden="true" />{success}</span><span className="count-failure"><X aria-hidden="true" />{failure}</span><span className="count-waiting"><Circle aria-hidden="true" />{waiting}</span></div>
            <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon-sm" aria-label="刷新模型目录" onClick={refresh} disabled={busy || loading} />}><RefreshCw /></TooltipTrigger><TooltipContent>刷新目录</TooltipContent></Tooltip>
            <Dialog><DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="探测设置" />}><Settings2 /></DialogTrigger><DialogContent><DialogHeader><DialogTitle>探测设置</DialogTitle><DialogDescription className="sr-only">设置并发数与请求超时</DialogDescription></DialogHeader><FieldGroup>
              <Field><FieldLabel htmlFor="concurrency">并发数</FieldLabel><Select items={concurrencyItems} value={concurrency} disabled={busy} onValueChange={(value) => { if (value !== null) setConcurrency(value); }}><SelectTrigger id="concurrency" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectGroup>{concurrencyItems.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectGroup></SelectContent></Select></Field>
              <Field><FieldLabel htmlFor="timeout">超时 / 秒</FieldLabel><Input id="timeout" inputMode="numeric" value={timeout} disabled={busy} onChange={(event) => setTimeoutValue(event.target.value)} /></Field>
            </FieldGroup></DialogContent></Dialog>
          </div>
        </div>
        {busy && <Progress aria-label="探测进度" value={batch.done / batch.count * 100} />}
        <section className="provider-list" aria-label="匹配的服务商" aria-busy={loading}>
          {groups.map((group) => <ProviderCard key={group.provider} group={group} info={metadata.get(group.provider)} results={results} disabled={busy || loading} onSelect={(model) => setSelections((previous) => ({ ...previous, [model.provider]: model.id }))} onProbe={(id) => probe([id])} onCopy={copyText} />)}
          {!groups.length && <Empty><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle>{loading ? "正在读取" : "没有匹配的服务商"}</EmptyTitle><EmptyDescription>{loading ? "" : "换个关键词，或开启包含匹配"}</EmptyDescription></EmptyHeader></Empty>}
        </section>
        {logs.length > 0 && <Collapsible open={logsOpen} onOpenChange={setLogsOpen} className="run-records"><CollapsibleTrigger render={<Button variant="ghost" size="sm" />}><ChevronDown data-icon="inline-start" />运行记录</CollapsibleTrigger><CollapsibleContent><ScrollArea className="log-scroll" viewportRef={logPanel} viewportLabel="运行记录"><div className="probe-log" role="log">{logs.map((line, index) => <div key={index}>{line}</div>)}</div></ScrollArea></CollapsibleContent></Collapsible>}
        <div className="copy-notice" role="status">{notice}</div>
      </main>
    </ScrollArea>
  );
}
