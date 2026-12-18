# Pulsar

本地个人使用的模型搜索与连通性探测工具。CLI 和 Web 共用探测逻辑，读取 Pi 中的 Magpie 配置，无需重复填写网关地址和密钥。

状态：可运行｜创建：2026-12-17｜最近更新：2026-12-18

## 启动

需要 Node.js 24+、pnpm 12.28.0，以及正在运行的 Magpie。默认读取 ~/.pi/agent/models.json 的 providers.magpie。

~~~bash
cd /Users/wenyanglu/Workspace/github/pulsar
pnpm run web
~~~

打开 http://127.0.0.1:4321。迁移时已保留最新内嵌页面 src/page.ts，可直接启动；字体为 Inter + IBM Plex Mono，图标为 Tabler Outline。

指定其他端口或 Pi 配置：

~~~bash
pnpm run web --port 4331 --config /path/to/models.json
~~~

## 开发

根目录 CLI 没有运行时依赖，前端依赖在 web/。根目录和 web/package.json 均声明 packageManager；两个 pnpm-lock.yaml 分别记录包管理器和前端依赖锁定。

~~~bash
pnpm --dir web install --frozen-lockfile --ignore-scripts
pnpm test
pnpm run check:web
pnpm run coverage:scriptc
~~~

前端源码位于 web/src。修改后需要构建并重启 Web 才生效；编译前遵循 [AGENTS.md](AGENTS.md) 的许可约定：

~~~bash
pnpm run build:web
pnpm run web
~~~

build:web 构建 web/，再通过 scripts/embed-web.mjs 将 JS、CSS 和字体内嵌至 src/page.ts。web/dist 为可重建的中间产物；src/page.ts 随源码保留，以支持直接运行。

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

默认单次非流式请求，提示 Reply with OK.，max_tokens 为 32，不自动重试；并发 2、超时 20 秒。支持并发 1–4，保留 HTTP 错误、超时、空响应、格式异常及连接失败的区别。

## 配置与匹配

Pi provider 支持 api 为 openai-completions 或未设置的兼容网关，apiKey / headers 支持 Pi 环境变量插值与转义。暂不执行命令型凭据，也不读取 auth.json。

匹配忽略大小写，比较原始 ID、去掉第一段路由前缀的 ID 和名称；探测始终发送目录原始 ID。

| 匹配模式 | 行为 |
| --- | --- |
| strict | 完整匹配 |
| normalized | 忽略空格、点、下划线、连字符和斜杠后完整匹配 |
| contains | 子串匹配 |
| normalized-contains | 归一化后子串匹配；对应 Web 两个开关同时开启 |

Web 按服务商分组，每张卡片选择一个匹配模型；“全部探测”对每个可见服务商的选中模型发送一次请求，最多 100 个。CLI probe --all 探测筛选后的全部模型。auto 等路由的实际调度由 Magpie 决定。

## 服务商信息

Web 通过独立的 /api/providers 加载可选元数据。网关指向本机 3425 端口时，只读 ~/.config/magpie/providers.json，以路由 ID 关联名称、接口地址的 HTTP(S) origin 和启用状态；auto 不关联上游，未知信息省略。

平台标签根据服务商首页的明确品牌标记识别 new-api / sub2api，不通过域名、模型名或 API 协议推断。首页请求不携带凭据，不跟随重定向，单站超时 3 秒、最多读取 128 KiB、并发最多 4，结果缓存到刷新目录。白标、受保护或重定向站点可能无法识别。

五个卡片操作为编辑、终端、代码、探测和启停。终端展示可复制的 CLI 命令；代码展示实际请求并可复制模型 ID。编辑与启停当前为灰态，提示到 Magpie 操作；现有 Pi key 访问管理接口返回 403，没有扩大凭据权限或直接改写配置。

服务仅绑定 127.0.0.1，并校验 Host/Origin。API key 不进入浏览器或日志，不回显上游错误正文。关闭页面不会撤销已开始的批次。

## 代码与文档

| 路径 | 用途 |
| --- | --- |
| src/core.ts、src/probe-request.ts | CLI/Web 共用匹配和探测逻辑、请求体 |
| src/config.ts、src/provider-info.ts | Pi 配置、服务商信息白名单读取及平台识别 |
| src/cli.ts、src/web.ts、src/page.ts | CLI、本地 API 和已内嵌的 Web 页面 |
| web/src、web/components.json | React 界面、shadcn / Base UI 组件和配置 |
| [DESIGN.md](DESIGN.md) | 已确认的视觉和交互规范 |
| scripts/ | 前端内嵌和静态预览脚本 |
| tests/ | 配置、匹配、并发、接口一致性、元数据安全等离线测试 |
| [服务商卡片预览](docs/服务商卡片预览.html)、[图标对照](docs/图标风格对照.html) | 静态设计预览，全部使用演示数据 |
| screenshots/、docs/assets/ | 设计截图、官方图标源文件和来源记录 |
| [第三方许可证](web/THIRD_PARTY_LICENSES.md) | 组件、字体与图标的许可证 |
| [ScriptC 静态分析](docs/ScriptC静态分析.txt) | 历史分析报告，358/358 语句可分析，包含运行时类型和性能提示 |

历史设计对照保留，当前选择以 DESIGN.md 为准。更新图标预览可运行 node scripts/preview-icons.mjs，不需要编译前端。

## 验证与迁移

项目于 2026-12-18 从任务工作区迁入当前独立仓库。源代码、依赖锁文件、测试、已构建页面、设计文档、截图及许可证均保留；旧 npm 依赖备份、下载缓存和调试日志不迁入。

迁移状态：已完成。原任务目录已按用户要求删除，后续工作统一在本仓库进行。本地 Git 仓库已初始化为 main 分支，尚未提交或设置远程仓库。

迁移后 19 项离线测试、前端类型检查和离线锁文件安装均通过。104 个迁移文件已逐一核对，除命名和 README 调整外内容一致；最新内嵌页面保持原始 SHA-256。新目录 Web 启动验证通过，首页和模型目录均返回 HTTP 200，目录含 64 个模型；未发送真实推理，未重新编译代码。

## 未完成事项

- 编辑 / 启停服务商仍由 Magpie 管理。
- 自定义数据路径、非 3425 端口和远程网关的服务商元数据关联。
- ScriptC 二进制生成、跨平台一致性验证和公共包发布，package.json 保持 private。
- 真实推理与 Magpie 路由固定性的专项验证。

后续获准生成本机二进制时：

~~~bash
mkdir -p dist
pnpm --config.ignore-scripts=true dlx scriptc@0.6.0 build src/cli.ts -o dist/pulsar
~~~

参考：[ScriptC](https://scriptc.dev/) · [shadcn](https://ui.shadcn.com/) · [Afterglow](https://afterglow.thebuilder.dk/components) · [Tabler Icons](https://tabler.io/icons)。
