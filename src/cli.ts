#!/usr/bin/env node
import { loadMagpieConfig } from "./config.ts";
import { DEFAULT_OPTIONS, findModels, loadModels, probeMany, validateOptions, type MatchMode, type ProbeResult } from "./core.ts";
import { openBrowser } from "./browser.ts";

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(name + " 需要一个值");
  args.splice(index, 2);
  return value;
}

function flag(args: string[], name: string): boolean {
  const index = args.indexOf(name);
  if (index < 0) return false;
  args.splice(index, 1);
  return true;
}

function printResult(item: ProbeResult): void {
  console.log([item.status.toUpperCase(), item.modelId, item.elapsedMs + " ms", item.detail].join("\t"));
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log([
      "Pulsar · Magpie 模型搜索与探测",
      "  pulsar [web] [--port 4321] [--no-open]",
      "  pulsar models [--search <词>] [--match strict|normalized|contains|normalized-contains] [--provider <名>] [--json]",
      "  pulsar probe <模型原始 ID> [--timeout <毫秒>] [--json]",
      "  pulsar probe --all [--search <词>] [--match contains] [--provider <名>] [--concurrency 2]",
      "通用选项：--config <Pi models.json 路径>",
      "默认启动本地 Web 并打开浏览器；--no-open 仅启动服务。源码运行使用 node src/cli.ts。",
      "probe 会发送真实推理请求；--all 探测筛选后的全部模型。默认并发 2、超时 20000 ms。",
    ].join("\n"));
    return;
  }
  const command = !args.length || args[0].startsWith("--") ? "web" : args.shift();
  if (!["models", "probe", "web"].includes(command ?? "")) throw new Error("未知命令；使用 --help 查看用法");
  const configPath = option(args, "--config");
  if (command === "web") {
    const port = Number(option(args, "--port") ?? "4321");
    const noOpen = flag(args, "--no-open");
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("端口必须是 1–65535 的整数");
    if (args.length) throw new Error("存在未知参数");
    const { createWebServer } = await import("./web.ts");
    const config = await loadMagpieConfig(configPath);
    const server = createWebServer(config, await loadModels(config));
    server.on("error", () => { console.error("Web 启动失败；请检查端口是否已被占用"); process.exitCode = 1; });
    server.listen(port, "127.0.0.1", () => {
      const url = "http://127.0.0.1:" + port;
      console.log("本地 Web：" + url + "（Ctrl+C 停止）");
      if (!noOpen) openBrowser(url);
    });
    return;
  }
  const query = option(args, "--search");
  const mode = (option(args, "--match") ?? "strict") as MatchMode;
  const provider = option(args, "--provider");
  findModels([], { mode });
  const json = flag(args, "--json");
  const all = command === "probe" && flag(args, "--all");
  const options = {
    concurrency: command === "probe" ? Number(option(args, "--concurrency") ?? DEFAULT_OPTIONS.concurrency) : DEFAULT_OPTIONS.concurrency,
    timeoutMs: command === "probe" ? Number(option(args, "--timeout") ?? DEFAULT_OPTIONS.timeoutMs) : DEFAULT_OPTIONS.timeoutMs,
  };
  validateOptions(options);
  const id = command === "probe" && !all ? args.shift() : undefined;
  if (args.length) throw new Error("存在未知参数");
  if (command === "probe" && !all && (!id || id.startsWith("--"))) throw new Error("probe 需要模型原始 ID，批量探测需显式使用 --all");
  if (id && (query !== undefined || provider !== undefined || mode !== "strict")) throw new Error("筛选选项请与 probe --all 一起使用");
  const config = await loadMagpieConfig(configPath);
  const catalog = await loadModels(config);
  const matches = findModels(catalog, { query, mode, provider });
  if (command === "models") {
    if (json) console.log(JSON.stringify(matches, null, 2));
    else {
      for (const model of matches) console.log(model.id + "\t" + model.provider);
      console.log("共 " + matches.length + " 个模型");
    }
    return;
  }
  if (id && !catalog.some((model) => model.id === id)) throw new Error("模型 ID 不在当前 Magpie 目录中");
  const ids = id ? [id] : matches.map((model) => model.id);
  if (!ids.length) throw new Error("没有匹配模型，未发送探测请求");
  const results = await probeMany(config, ids, options, fetch, json ? () => {} : printResult);
  if (json) console.log(JSON.stringify(results, null, 2));
  if (results.some((result) => result.status !== "ok")) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "操作失败");
  process.exitCode = 1;
});
