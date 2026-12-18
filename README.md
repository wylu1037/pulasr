# Pulsar

本地个人使用的模型搜索与连通性探测工具。CLI 和 Web 共用探测逻辑，读取 Pi 中的 Magpie 配置，无需重复填写网关地址和密钥。

状态：可运行｜创建：2026-12-17｜最近更新：2026-12-18

## 开发启动

需要 Node.js 24+、pnpm 12.28.0，以及正在运行的 Magpie。默认读取 ~/.pi/agent/models.json 的 providers.magpie。

~~~bash
cd /Users/wenyanglu/Workspace/github/pulsar
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
~~~

打开 http://127.0.0.1:5173。一个进程同时提供 React 页面、热更新和 Hono API，不需要另开后端服务，也没有跨端口 API 代理。

保存 web/src 中的组件或样式后，页面自动更新；修改服务端 src/ 代码会重新加载服务端模块并刷新页面。开发重载会重建内存状态，修改代码前应等待当前探测完成。

开发时指定其他 Pi 配置：

~~~bash
PULSAR_CONFIG=/path/to/models.json pnpm dev
~~~

API 首次请求时读取配置和模型目录；初始化失败会返回 JSON 错误，修复配置或启动 Magpie 后刷新页面即可重试。打开页面和搜索不会发送推理请求。

pnpm dev 会即时编译开发模块，启动前遵循 [AGENTS.md](AGENTS.md) 的编译许可约定。

## 检查与生产运行

Node.js + Hono + Vite + React 单体应用。所有依赖、脚本、TypeScript / Vite 配置和 pnpm 锁文件统一在根目录；现有 React 组件仍位于 web/src。当前只有一个页面，暂未引入前端路由库。

~~~bash
pnpm test
pnpm run check
~~~

测试使用离线模拟网关；类型检查覆盖前端、服务端与测试，不生成代码。

生产运行先构建前端，再由 Node.js 服务同时提供静态页面和 API。构建前同样遵循 [AGENTS.md](AGENTS.md) 的许可约定：

~~~bash
pnpm build
pnpm run web
~~~

打开 http://127.0.0.1:4321。Vite 将前端输出至 dist/web，服务端直接运行 TypeScript 源码；不再生成或提交 src/page.ts。缺少前端产物时，启动会明确提示先构建。

指定其他生产端口或 Pi 配置：

~~~bash
pnpm run web --port 4331 --config /path/to/models.json
~~~

保留 check:web 和 build:web 作为旧命令别名。部署时需要 Node.js、服务端源码、运行依赖和 dist/web；当前不提供单文件可执行程序。

## CLI

只读搜索不会触发模型推理：

~~~bash
node src/cli.ts models --search gpt --match contains
node src/cli.ts models --search "gpt 6" --match normalized-contains --json
node src/cli.ts --help
~~~

下列命令会发送真实推理请求：

~~~bash
node src/cli.ts probe anyrouter/gpt-6-astra
node src/cli.ts probe --all --search gpt --match contains --concurrency 2
~~~

探测使用固定版本 `@earendil-works/pi-ai@1.10.0`，与本机 Pi 1.10.0 一致。按模型配置选择 OpenAI Completions、OpenAI Responses 或 Anthropic Messages，由 SDK 构造请求并解析流式响应；不启动 Pi Agent。提示仍为 Reply with OK.，输出预算为 32 token（模型上限更小时取较小值），不主动开启推理或提供工具，不自动重试。预算字段由协议及 compat 决定；采样参数不能更改所选模型、关闭流式或提高已经生成的预算字段，显式禁用预算字段的兼容性配置仍交给 SDK 处理。

默认并发 2、超时 20 秒；支持并发 1–4。超时覆盖请求发出到流读取结束，保留 HTTP 错误、超时、空响应、格式异常及连接失败的区别；收到部分文字但缺少协议要求的结束事件不会判为成功。后端仍在每个模型结束时发送一条 NDJSON 结果，网页、批次进度和并发控制沿用现有逻辑。

Zod 在 src/contracts.ts 中定义共享参数和响应格式。HTTP 探测请求的 concurrency / timeoutMs 必须为 JSON 数值，省略时使用默认值；不再隐式转换字符串、布尔值或 null。CLI 和 API 支持 100–120000 ms，网页设置支持 1–120 秒、最多三位小数。网页设置由 React Hook Form 校验，点击“应用设置”后生效，取消保留旧值。

网页对模型目录、服务商元数据及每条 NDJSON 探测结果进行运行时校验。Motion 只为卡片出现和复制提示提供轻淡入，遵循减少动态效果偏好；[动效对比](docs/motion-preview.html)提供两种无需构建的时序原型。

## 配置与匹配

读取 Pi `models.json` 的 `providers.magpie`。支持 `openai-completions`、`openai-responses`、`anthropic-messages`，未设置 provider API 时沿用原有的 `openai-completions` 默认值。`models` 中的 `api` / `baseUrl` 优先于 provider；网关目录中没有本地模型定义的 ID 使用 provider 默认设置。模型原始路由 ID 保持不变。

按 Pi 1.10.0 的规则合并 provider / model / modelOverrides 中的 `compat`、模型采样参数、thinkingLevelMap、输出及上下文上限。兼容性中的路由及模板参数按字段合并；headers 不区分大小写，model 定义中的 headers 优先于 modelOverrides 中的同名 header，后两者均可覆盖 provider。`apiKey` / `headers` 支持环境变量插值与转义；暂不执行命令型凭据、不读取 `auth.json` 或 Pi 扩展，不复现完整 Agent 的系统提示、工具和会话历史。

使用 SDK 的 `pi/1.10.0 (<平台>; <运行时>; <架构>)` User-Agent 与 Pi 的应用归属信息，显式配置的请求头可覆盖默认值。OpenAI 协议由 SDK 使用 Bearer 鉴权，Anthropic API key 使用 `x-api-key`；`authHeader: true` 会显式添加 Bearer 头，false 不会禁止 SDK 自身的鉴权。每次探测使用独立会话 ID，使配置的会话关联头生效，但不复用服务端续接状态。最终中转站收到的请求头仍取决于 Magpie 的转发规则。

匹配忽略大小写，比较原始 ID、去掉第一段路由前缀的 ID 和名称；探测始终发送目录原始 ID。

| 匹配模式 | 行为 |
| --- | --- |
| strict | 完整匹配 |
| normalized | 忽略空格、点、下划线、连字符和斜杠后完整匹配 |
| contains | 子串匹配 |
| normalized-contains | 归一化后子串匹配；对应 Web 两个开关同时开启 |

Web 默认同时开启归一化与包含匹配：名称与 ID 均支持局部搜索，忽略大小写与分隔符，例如 gpt 6 可匹配 gpt-6-astra；关闭开关可收紧匹配。CLI 仍默认完整匹配。

Web 固定排除 auto 服务商，以 Select 下拉框按服务商 ID 精确筛选，选项保留完整目录中的服务商。每张卡片选择一个匹配模型；“全部探测”对每个可见服务商的选中模型发送一次请求，最多 100 个。CLI probe --all 探测筛选后的全部模型，其 auto 路由的实际调度仍由 Magpie 决定。

搜索区和结果栏保持固定，只滚动卡片区域。两个匹配开关收进搜索框右侧的弹层（B 布局），点击外部或 Escape 关闭。滚动条采用 shadcn/ui 风格，悬浮、键盘聚焦或滚动时显示。

有运行记录后，结果栏显示记录入口，打开独立模态窗查看，入口图标随开关状态变化。日志区域独立滚动，关闭后保留记录及卡片滚动位置，不挤占列表高度。

网页使用方案 C 的结果分段进度：最多 24 项时一项一格，绿色为可用、红色为已返回的失败、灰色为未收到结果；更多时按数量比例聚合。完成数包含成功和失败，始终按本轮批次计算，不受筛选或历史结果影响。中断保留真实完成数及灰色未返回部分；完成摘要保留到下次探测或刷新目录。

结果栏右侧三项数字独立统计当前筛选列表中各卡片选中模型的可用、失败、未探测或探测中状态，含列表内未滚动到的卡片。单独探测一个模型后，其他卡片结果仍计入；切换模型或筛选条件后重新计算。

## 服务商信息

Web 通过独立的 /api/providers 加载可选元数据。网关指向本机 3425 端口时，只读 ~/.config/magpie/providers.json，以路由 ID 关联名称、接口地址的 HTTP(S) origin 和启用状态；未知信息省略。

平台标签根据服务商首页的明确品牌标记识别 new-api / sub2api，不通过域名、模型名或 API 协议推断。首页请求不携带凭据，不跟随重定向，单站超时 3 秒、最多读取 128 KiB、并发最多 4，结果缓存到刷新目录。白标、受保护或重定向站点可能无法识别。

五个卡片操作为编辑、终端、代码、探测和启停。终端展示可复制的 CLI 命令；代码展示不含凭据的探测输入并可复制模型 ID，说明实际协议和请求参数由 Pi 配置生成。编辑与启停当前为灰态，提示到 Magpie 操作；现有 Pi key 访问管理接口返回 403，没有扩大凭据权限或直接改写配置。

服务仅绑定 127.0.0.1，并校验 Host/Origin。API key 不进入浏览器或日志，不回显上游错误正文。关闭页面不会撤销已开始的批次。

## 代码与文档

| 路径 | 用途 |
| --- | --- |
| src/core.ts、src/pi-probe.ts、src/probe-request.ts | CLI/Web 共用匹配、并发和结果分类，Pi SDK 请求适配及不含凭据的探测输入 |
| src/contracts.ts | 前后端共享 Zod 校验规则与推导类型，不读取配置或密钥 |
| src/config.ts、src/provider-info.ts | Pi 配置、服务商信息白名单读取及平台识别 |
| src/app.ts | Hono API、请求校验和流式探测响应 |
| src/dev.ts、vite.config.ts | 同一开发服务内加载 API 和 React 热更新 |
| src/cli.ts、src/web.ts | CLI 与生产 Node.js 服务入口 |
| web/src、components.json | React 界面、shadcn / Base UI 组件和配置 |
| web/src/ProbeSettings.tsx、web/src/probe-settings.ts | React Hook Form 设置表单及秒到毫秒的校验转换 |
| dist/web | Vite 构建的页面与静态资源，不提交 Git |
| [DESIGN.md](DESIGN.md) | 已确认的视觉和交互规范 |
| scripts/ | 静态设计预览脚本 |
| tests/ | 配置、匹配、并发、接口一致性、元数据安全等离线测试 |
| [服务商卡片预览](docs/服务商卡片预览.html)、[图标对照](docs/图标风格对照.html) | 静态设计预览，全部使用演示数据 |
| screenshots/、docs/assets/ | 设计截图、官方图标源文件和来源记录 |
| [第三方许可证](web/THIRD_PARTY_LICENSES.md) | 组件、字体与图标的许可证 |
| [ScriptC 静态分析](docs/ScriptC静态分析.txt) | 历史分析报告，358/358 语句可分析，包含运行时类型和性能提示 |

历史设计对照保留，当前选择以 DESIGN.md 为准。更新图标预览可运行 node scripts/preview-icons.mjs，不需要编译前端。

## 验证与迁移

项目于 2026-12-18 从任务工作区迁入当前独立仓库。迁移时保留源代码、依赖锁文件、测试、已构建页面、设计文档、截图及许可证；旧 npm 依赖备份、下载缓存和调试日志不迁入。后续 Hono 重构将内嵌页面改为 dist/web 静态资源，并统一根目录依赖。

迁移状态：已完成。原任务目录已按用户要求删除，后续工作统一在本仓库进行。

重构、参数校验及分段进度已通过 45 项离线测试和全项目类型检查；依赖兼容检查通过。静态资源服务使用测试文件验证，尚未执行真实前端构建和开发热更新验收；未发送真实模型推理。历史 ScriptC 分析报告仅对应旧实现。

## 未完成事项

- 编辑 / 启停服务商仍由 Magpie 管理。
- 自定义数据路径、非 3425 端口和远程网关的服务商元数据关联。
- 单文件可执行程序的打包方案、跨平台一致性验证和公共包发布，package.json 保持 private。
- 真实推理与 Magpie 路由固定性的专项验证。

参考：[Hono](https://hono.dev/) · [Vite](https://vite.dev/) · [shadcn](https://ui.shadcn.com/) · [Afterglow](https://afterglow.thebuilder.dk/components) · [Tabler Icons](https://tabler.io/icons)。
