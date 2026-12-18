# Pulsar 开发约定

- 使用 pnpm，版本由根目录 package.json 的 packageManager 固定；前后端依赖统一在根目录，保留单份 pnpm 锁文件。
- 未经用户明确允许，不得执行前端或后端编译。依赖安装使用 --ignore-scripts；测试和 tsc --noEmit 可执行。
- 前端遵循 DESIGN.md，复用现有 shadcn / Base UI 组件；字体为 Inter + IBM Plex Mono，图标为 Tabler Outline 1.5px。
- 不使用原生下拉框或 confirm 弹窗，滚动区使用现有 ScrollArea。
- 只修改任务所需代码；避免无关重构。前端源码在 web/src，Hono API 在 src/app.ts，生产静态资源由获准的 pnpm build 输出至 dist/web，不手改或提交构建产物。
- pnpm dev 在同一进程和端口运行 Vite 页面与 Hono API；启动会即时编译，同样需要明确授权。生产服务使用 pnpm run web。
- 验证优先使用 pnpm test 和 pnpm run check；真实模型推理需明确授权。不要将 Pi 或 Magpie 密钥写入仓库、浏览器或日志。
- 浏览器交互使用 playwright-cli；在 tmp/ 中执行并在完成后关闭本次会话。
- 临时输出放 tmp/。Git 提交信息遵循 Conventional Commits；未经请求不自动提交或推送。
