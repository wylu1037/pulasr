import { Hono } from "hono";
import { createApp, localOnly, type AppEnv } from "./app.ts";
import { loadMagpieConfig } from "./config.ts";
import { loadModels } from "./core.ts";

const app = new Hono<AppEnv>();
let api: Promise<ReturnType<typeof createApp>> | undefined;

app.use("*", localOnly);
app.all("*", async (c) => {
  try {
    api ??= loadMagpieConfig(process.env.PULSAR_CONFIG).then(async (config) => createApp(config, await loadModels(config)));
    return await (await api).fetch(c.req.raw, c.env);
  } catch {
    api = undefined;
    return c.json({ error: "初始化失败；请检查 Pi 配置和 Magpie 连接后刷新页面" }, 503);
  }
});

export default app;
