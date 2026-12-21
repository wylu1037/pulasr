#!/usr/bin/env node
import { loadMagpieConfig } from "./config.ts";
import { loadModels } from "./core.ts";
import { createWebServer } from "./web.ts";
import { openBrowser } from "./browser.ts";

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(name + " requires a value.");
  args.splice(index, 2);
  return value;
}

function flag(args: string[], name: string): boolean {
  const index = args.indexOf(name);
  if (index < 0) return false;
  args.splice(index, 1);
  return true;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log([
      "🚀 Pulsar — local model discovery and probing",
      "",
      "Usage: pulsar [options]",
      "",
      "  --port <number>  Port to listen on (default: 4321)",
      "  --config <path>  Pi models.json file (default: ~/.pi/agent/models.json)",
      "  --no-open        Start without opening a browser",
      "  -h, --help       Show this help",
      "",
      "Start the web app and open it in your default browser.",
      "Search models, run probes, and check fingerprints in the web app.",
    ].join("\n"));
    return;
  }
  const configPath = option(args, "--config");
  const port = Number(option(args, "--port") ?? "4321");
  const noOpen = flag(args, "--no-open");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Port must be an integer between 1 and 65535.");
  if (args.length) throw new Error("Unknown arguments. Pulsar launches the web app; use --help to see startup options.");
  const config = await loadMagpieConfig(configPath).catch(() => {
    throw new Error("Unable to load Pi configuration. Check your models.json, magpie provider, and required environment variables. Use --config to specify a file.");
  });
  const models = await loadModels(config).catch(() => {
    throw new Error("Unable to load the model catalog. Check that Magpie is running and your gateway address and credentials are valid.");
  });
  const server = createWebServer(config, models);
  server.on("error", () => {
    console.error("❌ Unable to start Pulsar. The port may already be in use; try --port with a different number.");
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    const url = "http://127.0.0.1:" + port;
    console.log(["", "🚀 Pulsar is ready", "", "  🌐 Local: " + url, "  Press Ctrl+C to stop.", ""].join("\n"));
    if (!noOpen) openBrowser(url);
  });
}

main().catch((error: unknown) => {
  console.error("❌ " + (error instanceof Error ? error.message : "Unable to start Pulsar."));
  process.exitCode = 1;
});
