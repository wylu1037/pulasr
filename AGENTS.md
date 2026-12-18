# Pulsar 开发约定

- 使用 pnpm，版本由 package.json 的 packageManager 固定；前端依赖在 web/，保留 pnpm 锁文件。
- 未经用户明确允许，不得执行前端或后端编译。依赖安装使用 --ignore-scripts；测试和 tsc --noEmit 可执行。
- 前端遵循 DESIGN.md，复用现有 shadcn / Base UI 组件；字体为 Inter + IBM Plex Mono，图标为 Tabler Outline 1.5px。
- 不使用原生下拉框或 confirm 弹窗，滚动区使用现有 ScrollArea。
- 只修改任务所需代码；避免无关重构。src/page.ts 为内嵌页面产物，应通过获准的 pnpm run build:web 更新，不手改压缩内容。
- 验证优先使用 pnpm test 和 pnpm run check:web；真实模型推理需明确授权。不要将 Pi 或 Magpie 密钥写入仓库、浏览器或日志。
- 浏览器交互使用 playwright-cli；在 tmp/ 中执行并在完成后关闭本次会话。
- 临时输出放 tmp/。Git 提交信息遵循 Conventional Commits；未经请求不自动提交或推送。
