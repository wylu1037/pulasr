# Pulsar

[![Version](https://img.shields.io/badge/version-0.1.0-2563EB?style=flat-square)](package.json)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-12.28.0-F69220?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Hono](https://img.shields.io/badge/Hono-E36002?style=flat-square&logo=hono&logoColor=white)](https://hono.dev/)

**搜索 Magpie 网关中的模型，检查模型连通性。**

[English](README.md) | 简体中文

Pulsar 是一个本地模型搜索与连通性探测工具，提供 Web 界面和 CLI。它复用 Pi 配置中的 Magpie 服务商，包括模型级 API 与兼容性设置。

[快速开始](#-快速开始) · [CLI](#-cli) · [配置](#-配置) · [开发](#-开发)

## ✨ 功能

- **灵活搜索** — 按服务商、模型 ID 或名称筛选，支持精确、归一化及子串匹配。
- **单个与批量探测** — 检查单个模型或筛选后的模型，支持设置并发数和超时。
- **兼容 Pi 请求配置** — 根据模型配置选择 OpenAI Completions、OpenAI Responses 或 Anthropic Messages。
- **实时结果** — 在 Web 界面查看模型状态、耗时、批次进度与会话日志，也可通过 CLI 导出 JSON。
- **本地运行** — Web 服务监听本机地址，API 凭据保留在服务端。

## 🚀 快速开始

### 环境要求

- Node.js **24+**
- pnpm **12.28.0**，由 `package.json` 固定
- 已启动 Magpie 网关，并在 Pi 的 `~/.pi/agent/models.json` 中配置 `providers.magpie`

### 安装与启动

```sh
git clone https://github.com/wylu1037/pulasr.git pulsar
cd pulsar
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

打开 <http://127.0.0.1:5173>。同一个开发服务提供 React 页面与 Hono API，并支持前后端热更新。

打开页面和搜索目录会读取模型与服务商信息。启动探测时会发送真实推理请求。

### 生产运行

```sh
pnpm build
pnpm run web
```

服务启动后自动打开 <http://127.0.0.1:4321>，通过 `--no-open` 可关闭自动打开。Vite 将前端资源输出至 `dist/web`，由 Node.js 同时提供静态资源和 API。以源码方式部署时需要服务端源码、运行依赖与 `dist/web`。

启动服务时可指定端口和 Pi 配置路径。

```sh
pnpm run web --port 4331 --config /path/to/models.json
```

### 独立二进制与全局命令

构建机额外需要安装 Bun；依赖仍由 pnpm 管理。以下命令为当前操作系统和 CPU 架构生成单个可执行文件，内含运行时、Web 资源、Pi 请求依赖，以及 lmfpd 检测代码和参考数据。

```sh
pnpm run build:binary
pnpm run test:binary
pnpm run install:binary
```

构建产物位于 `dist/pulsar`（Windows 为 `dist/pulsar.exe`）。安装命令将其复制到 `~/.local/bin/pulsar`，不依赖仓库路径，也不改动终端配置。运行时无需安装 Node.js、pnpm 或 Bun，但仍需 Pi 配置和可连接的 Magpie 网关。macOS Apple Silicon 已验证；其他平台需分别构建和验证。二进制不包含本机配置或密钥。

确保 `~/.local/bin` 位于 PATH 中。如果尚未配置，在 `~/.zshrc` 中添加以下一行并重新打开终端：

```sh
export PATH="$HOME/.local/bin:$PATH"
```

此后在任意目录执行：

```sh
pulsar                     # 启动 Web 并自动打开默认浏览器
pulsar --no-open           # 只启动 Web
pulsar --port 4331         # 指定端口
pulsar --config /path/to/models.json
pulsar --help
```

服务默认监听 `127.0.0.1:4321`，终端按 Ctrl+C 停止。浏览器关闭后服务仍运行；端口被占用时退出并提示。当前目录中的 `.env` 和 Bun 配置不会自动加载；凭据环境变量需由终端提供。原有 `models`、`probe`、`web` 子命令仍可使用。

可通过 `PULSAR_INSTALL_DIR=/absolute/path pnpm run install:binary` 更改安装目录，并将该目录加入 PATH。升级时重新构建、测试和安装，然后重启 Pulsar；卸载时删除已安装的可执行文件。安装和二进制测试不会隐式构建；没有构建产物时，常规测试会跳过二进制集成测试。

## 💻 CLI

### 搜索模型

```sh
node src/cli.ts models --search gpt --match contains
node src/cli.ts models --search 'gpt 6' --match normalized-contains --json
node src/cli.ts models --provider provider-id
```

### 执行探测

将 `provider/model-id` 替换为模型目录返回的 ID。每次探测都会发送真实推理请求。

```sh
node src/cli.ts probe provider/model-id
node src/cli.ts probe provider/model-id --timeout 30000 --json
node src/cli.ts probe --all --search gpt --match contains --concurrency 2
```

所有命令均可通过 `--config /path/to/models.json` 指定其他 Pi 配置。运行 `node src/cli.ts --help` 查看命令说明。任一模型探测失败时，探测命令的退出码为 `1`。

### 匹配方式

匹配忽略大小写，同时检查完整模型 ID、去掉第一段路由前缀后的 ID 和显示名称。

| 模式 | 行为 |
| --- | --- |
| `strict` | 精确匹配 |
| `normalized` | 去掉空白、点、下划线、连字符和斜杠后精确匹配 |
| `contains` | 子串匹配 |
| `normalized-contains` | 归一化后子串匹配 |

CLI 默认使用 `strict`。Web 界面默认使用 `normalized-contains`，并按服务商分组。网页批量探测每张卡片当前选中的模型，每批最多 100 个。CLI 的 `probe --all` 探测筛选后的全部模型。Web 目录会排除 `auto` 服务商。

## 🔧 配置

Pulsar 默认读取 `~/.pi/agent/models.json` 中的 `providers.magpie`。启动前，请先在 Pi 中配置网关地址和凭据。

| 设置 | 支持的行为 |
| --- | --- |
| API | `openai-completions`（默认）、`openai-responses` 或 `anthropic-messages` |
| 模型定义 | 模型级 `api` 和 `baseUrl` 优先于服务商默认值 |
| 模型选项 | 按 Pi 规则合并 `compat`、请求头、采样参数、上下文和输出上限 |
| 凭据 | `apiKey` 与请求头值支持 `$NAME` 和 `${NAME}` 环境变量插值 |

请在启动 Pulsar 的进程中设置引用的环境变量。网关目录中的模型 ID 没有本地定义时，使用服务商默认设置。探测使用目录中的原始模型 ID。

开发服务通过 `PULSAR_CONFIG` 选择其他配置文件。

```sh
PULSAR_CONFIG=/path/to/models.json pnpm dev
```

### 探测行为

探测使用固定版本的 `@earendil-works/pi-ai@1.10.0` SDK 构造请求并解析流式响应。每次探测只尝试一次，提示为 `Reply with OK.`，默认输出预算为 32 token，并受模型配置的输出上限约束。实际预算字段由协议及兼容性设置决定。

| 选项 | 默认值 | 范围 |
| --- | --- | --- |
| 并发数 | 2 | 1–4 |
| 超时 | 20 秒 | CLI 和 API 支持 100–360,000 毫秒 |

网页设置支持 1–360 秒（最长 6 分钟）超时，最多保留三位小数。超时覆盖请求发出至完整响应流读取结束。成功结果要求响应流完整结束，并包含文本或思考内容。结果区分成功、空输出、HTTP 错误、格式异常或流中断、超时和网络错误。

`/api/probe` 的 NDJSON 流在模型获得执行名额时发送 `{ "type": "started", "modelId": "…" }`，完成后发送结果对象。排队中的卡片保持静止，实际探测时才播放边框动效；开始事件不计入完成数。

### 服务商信息

网关位于本机 `3425` 端口时，Web 界面可从 `~/.config/magpie/providers.json` 读取服务商名称、origin 和启用状态。它也会通过服务商首页的明确品牌标记识别 `new-api` 与 `sub2api`，首页请求不携带凭据。编辑和启停服务商在 Magpie 中完成。

## 🧩 开发

在仓库根目录运行离线测试与类型检查。

```sh
pnpm test
pnpm run check
```

测试使用模拟网关响应。类型检查通过 `tsc --noEmit` 覆盖前端、后端和测试。所有依赖与 pnpm 锁文件统一在仓库根目录，`check:web` 和 `build:web` 脚本保留为兼容别名。

开发热更新会重建服务端状态，请等待当前批次结束后再修改服务端代码。编码代理执行构建、启动开发服务和发送真实推理请求时，须遵循仓库的授权约定。[代理开发约定](AGENTS.md)

### 项目结构

| 路径 | 用途 |
| --- | --- |
| `src/` | CLI、Hono API、Pi 配置和共享探测逻辑 |
| `web/src/` | React 界面和 UI 组件 |
| `tests/` | 离线单元测试和集成测试 |
| `docs/` | 设计说明、静态预览及素材来源 |
| `scripts/` | 二进制构建、安装和静态设计预览工具 |
| `dist/web/` | 构建生成的前端资源 |
| `dist/pulsar` | 当前平台的独立可执行文件（Windows 为 `.exe`） |

## 🔒 安全与当前限制

- Web 服务绑定 `127.0.0.1` 并校验 Host 和 Origin。凭据保留在服务端，返回给浏览器的错误信息会排除上游错误正文。
- 关闭浏览器后，已经开始的探测批次会继续在服务端运行。
- Pi 配置支持 Magpie 服务商、环境变量凭据和模型覆盖设置。命令型凭据、`auth.json` 和 Pi 扩展暂未支持。
- 服务商元数据读取目前依赖标准的本机 Magpie 配置路径与 `3425` 端口。

## 📚 相关文档

- [设计规范](DESIGN.md)
- [服务商卡片布局预览](docs/design-demos/card-layout/README.md)
- [探测进度预览](docs/design-demos/probe-progress/README.md)
- [探测反馈对比](docs/design-demos/probe-feedback/index.html)
- [第三方声明](web/THIRD_PARTY_LICENSES.md)
- [模型 Logo 来源与许可](web/src/assets/model-logos/README.md)
