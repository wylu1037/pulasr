# Terminal 风格开源 UI 组件选型

> 历史选型资料。用户后续上传了浅色服务商卡片参考图，当前布局和配色以任务根目录 DESIGN.md 及“服务商卡片预览.html”为准；继续复用这里选定的组件交互。

核验日期：2026-12-17。用户已选择 Afterglow；真实组件与主题源码已接入 web/，等待编译后验收。下文保留各候选的对比资料。

## 结论

最终选择 Afterglow：green phosphor 主题、直角等宽控件、即时探测日志，不启用扫描线和打字动画。补充使用 shadcn Field 与 ToggleGroup，并沿用 Afterglow 配色。各方案仍可在 [官网实拍对比](UI风格对比.html) 查看，每张截图可点击放大。

| 方案 | 与 shadcn 的关系 | 优点 | 取舍/适用范围 |
| --- | --- | --- | --- |
| [Afterglow](https://github.com/thebuilder/afterglow) | shadcn registry，交互控件基于 Base UI | 基础控件齐全，含输入、表格、Tabs、按钮、终端窗口等；主题一致 | React 与样式依赖较多；CRT 扫描线、发光建议减少。适合整页统一复古风格 |
| [Terminal UI Theme](https://github.com/rampstackco/terminal-ui-theme) | CSS 主题；提供到 shadcn 语义变量的映射 | 纯 CSS，无构建即可用；字体、颜色、状态与边框一致 | 是主题及基础样式，不是完整 React 交互库。适合本地个人工具或给已有 shadcn 页面换风格 |
| [Magic UI Terminal](https://github.com/magicuidesign/magicui) | shadcn 社区组件，CLI 可安装 | 文档完整，适合展示命令和逐行输出 | 单个终端展示框，不包括表格/筛选 UI。实际实时日志建议关闭 sequence 与延迟动画 |
| [gbvillarinho/termcn](https://github.com/gbvillarinho/termcn) | 仓库宣称基于 shadcn，Catppuccin Mocha + JetBrains Mono + 直角 | 视觉方向贴合开发者工具 | 本次官网是占位页，README 中 registry 地址通过 shadcn CLI 验证不可用；暂不推荐直接依赖 |

四个仓库均声明 MIT；Afterglow 附带的 IBM Plex Mono 字体另遵循 SIL OFL 1.1。使用源码时保留对应许可证。Magic UI 的免费 Terminal 与其付费模板产品分别对待，此处不涉及付费模板。

## 验证与接入边界

- Afterglow 的 button registry 可被 shadcn CLI 读取，依赖 @base-ui/react、class-variance-authority 及 Afterglow theme；完整项目还应逐个审查所采用的组件。
- Magic UI 的 @magicui/terminal 可被 search/view 读取；源码使用 React、motion/react 与 cn。实际接入时应核对 motion 依赖是否已安装，不能仅凭 registry 返回成功就认定所有依赖完整。
- Terminal UI Theme 提供纯 CSS 与 Tailwind 路径，并给出 shadcn 变量桥接示例。此方案没有在本任务中安装，当前页面只是功能原型。
- termcn 原地址 https://termcn.com/r/styles/termcn/button.json 不可用；不要根据 README 中的安装说明直接假定 registry 正常。
- 另有同名 shadcn-labs/termcn，基于 Ink/OpenTUI 构建真正的终端界面；与 gbvillarinho 的网页视觉组件不是同一项目，不作为本轮 Web 方案推荐。
- Context7 检索 termcn 返回了上述 Ink/OpenTUI 同名项目，未收录本轮所找的 gbvillarinho/termcn。选型结论以各仓库、许可证、官网及 CLI 实际核验为准。

建议只使用一套主视觉。表格、搜索、筛选保留普通控件；终端风格主要体现在等宽字体、直角、细边框与状态色。日志实时显示，避免打字机动画拖慢反馈。

## 实际效果与来源

### Terminal UI Theme

![官网演示](../screenshots/TerminalTheme演示.png)

- [可交互演示](https://rampstackco.github.io/terminal-ui-theme/demo/)
- [源码与许可证说明](https://github.com/rampstackco/terminal-ui-theme)
- 不带前端构建的 CSS 路径最容易与当前 ScriptC 服务方案搭配。

### Afterglow

![官网组件展示](../screenshots/Afterglow组件库.png)

- [组件库](https://afterglow.thebuilder.dk/components)
- [MIT 及字体许可](https://github.com/thebuilder/afterglow/blob/main/LICENSE)
- 可用 shadcn CLI 的 view 先审查 https://afterglow.thebuilder.dk/r/button.json；实际安装前应阅读需要的组件文档与依赖。

### Magic UI Terminal

![官网终端演示](../screenshots/MagicUI终端.png)

- [组件文档](https://magicui.design/docs/components/terminal)
- [MIT 许可](https://github.com/magicuidesign/magicui/blob/main/LICENSE.md)
- 组件名称为 @magicui/terminal。Terminal 的 sequence 可关闭顺序动画，避免日志更新被动画排队。

### termcn 的来源

- [gbvillarinho/termcn](https://github.com/gbvillarinho/termcn)
- [MIT 许可](https://github.com/gbvillarinho/termcn/blob/main/LICENSE)
- [原官网](https://termcn.com/)：本次核验返回“Lançamento em breve”占位页，未提供可用组件文档。
