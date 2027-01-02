# Changelog

## 1.0.12-fork.1

### 仓库与发布

- 本 fork（`Reroll24/dsh-skillhub`）由 Reroll24 维护自己的发布版本，`1.0.12-fork.1` 是本 fork 的首个发布；包名 / bundle 名 / 前端注册名改为 `@reroll24/dsh-skillhub`。本 fork 不发布 npm 包，统一通过 `fork-v*` tag 与 GitHub Release 安装（首个发布为 `fork-v1.0.12-fork.1`）；`package.json`、`cordis.patch.yml` 与 README 同步更新。上游版权（MIT © aa2246740）与署名保留。

### 新增

- 新增默认关闭的 `includeWorkspaceSkills` 配置：开启后按 DSH 官方 `@deepseek-ai/dsh-skill-filesystem` 规则发现当前工作区项目根的 `<项目根>/.dsh/skills`（`project-dsh`）与 `<项目根>/.agents/skills`（`project-agents`）本地 skill；项目根取最近的 `.git` 祖先，无 `.git` 时回退当前目录。
- 设置页 `skill&mcp` 新增「设置」页签，提供「工作区本地技能」开关（写入 `includeWorkspaceSkills`）；保存后即时热更新目录，无需重启。
- 设置页 `skill&mcp` 的技能列表中，在全局分类下方增加独立的「项目技能」卡片，卡片标题栏内的「工作区」下拉框用于切换已登记工作区，且只影响该卡片中的项目级 skill；原有 Agent 目录 / DSH 目录的个人技能不受影响。
- 输入框「技能」面板自动显示当前会话工作区的项目级 skill，区分「工作区 · .dsh/skills」与「工作区 · .agents/skills」来源。
- 项目级开关保存在 `$DSH_HOME/skillhub/`，skill ID 带项目作用域哈希，多个工作区互不影响，且不写入或删除工作区文件。
- provider 按官方优先级接入工作区副本：`project-dsh`（rank 50）> `project-agents`（150）> 自定义根（300）> `user-dsh`（350）> `user-agents`（351）。同名副本各自保留独立开关：都开启时项目级胜出；关闭项目级但用户级仍开启时，自动改用用户级同名副本；全部关闭时以不可调用候选遮蔽官方 provider，不再提供该名字。若某个名字存在项目级副本，选中候选（包括回退的用户级副本、较低优先级的项目级副本）会带上该名字最高项目级优先级 rank，确保官方 filesystem provider 不会重新露出被关闭的项目级版本。

### 界面

- 输入框技能面板改为向上弹出，并按可用空间限制高度。
- 技能行重做为来源卡片样式，标题按相对层级显示，文件夹箭头改为内联布局。
- 工作区本地技能相关选项整理进设置页，并补充 Global 作用域说明。
- MCP 行改为扁平布局，增加来源徽标，并展示不可切换的原因。
- 行内徽标仅在开关值被项目层或对话层覆盖时显示“项目覆盖 / 本对话覆盖”，全局默认行不再显示。

### 兼容

- `includeWorkspaceSkills` 默认 `false`：不配置时仍只扫描 `~/.agents/skills` 与 `$DSH_HOME/skills`，保持 ADR 0001 契约与 1.0.11 的默认行为。
- HTTP `/skillhub/catalog` 新增 `workspaceSkills` 布尔字段与可选 `workspaceRoot` 字段，供客户端决定是否展示工作区选择条。
- HTTP `/skillhub/config` 新增保存 `includeWorkspaceSkills` 的接口，保存后刷新目录缓存。

- 适配 DeepSeek Harness **0.4.0-rc.1** 起的 0.4.0 线（实测 `0.4.0-rc.1` 与 `0.4.0-rc.2`，含正式版 0.4.0；`@deepseek-ai/cordis@4.3.0`、`@deepseek-ai/schemastery@3.21.0`）。`engines.dsh` 与全部 `@deepseek-ai/dsh-*` peer 范围为 `>=0.2.2-rc.1 <0.2.3-0 || >=0.3.0-rc.1 <0.3.1-0 || >=0.4.0-rc.1 <0.4.1-0`：接受 0.2.2/0.3.0 旧线与 0.4.0-rc.1、0.4.0-rc.2、0.4.0，拒绝 0.4.0 alpha 与 0.4.1。开发依赖钉在 `0.4.0-rc.2`。0.4.0-rc.1 相对 rc.2 没有破坏性变更（升级指南无 `v0.4.0-rc.1` 条目，rc.2 仅修复新建文件权限与分叉按钮显示），另在临时环境以 `0.4.0-rc.1` 依赖跑通类型检查、构建与加载测试；源码无需改动。
- Cordis peer 为 `^4.1.0 || ~4.2.0 || ~4.3.0`，Schemastery peer 为 `^3.19.0 || ~3.20.0 || ~3.21.0`；`tools/client-build.js` 同步 `dsh-v0.4.0-rc.2` 的 `INLINE_SAFE` 规则。
- 测试：兼容加载测试更新为 `0.4.0-rc.2` 与 Cordis 4.3，版本范围断言覆盖 0.4.0-rc.1 起的 0.4.0 线；`pnpm pack` 契约测试可在 Windows 上运行。

## 1.0.11

### 兼容

- 适配 DeepSeek Harness **0.3.0-rc.1**（`@deepseek-ai/cordis@4.2.0`、`@deepseek-ai/schemastery@3.20.0`）。`engines.dsh` 与全部 `@deepseek-ai/dsh-*` peer 范围为 `>=0.2.2-rc.1 <0.2.3-0 || >=0.3.0-rc.1 <0.3.1-0`：接受 0.2.2-rc.x、稳定版 0.2.2、0.3.0-rc.1 与稳定版 0.3.0，拒绝 0.2.3、0.3.0 alpha 与 0.3.1。开发依赖钉在 `0.3.0-rc.1`（npm 上已有 `0.3.0-rc.2`，不能写成范围）。另加 `@deepseek-ai/dsh-app-boot@0.3.0-rc.1`，只用于开发期调用官方 `evaluatePluginCompatibility`。
- Cordis peer 为 `^4.1.0 || ~4.2.0`，Schemastery peer 为 `^3.19.0 || ~3.20.0`。0.2.2 仍留在范围内：路由 `auth` 在 0.2.2 被忽略；`connection.admit` 与 `tools.getAll` 在缺失时回退到 `requestRejection` 与 `tools.schemas`。
- 0.3.0-rc.1 破坏点：`connection.requestRejection` 删除，改走 `admit()`（拒绝码新增 503）。Cordis 把服务名 `connection.authentication` 映射到可追踪的 `connection` 代理上，直接调用代理的 `admit()` 会因未 inject 该服务而抛错；插件改为对原始服务实例调用，因此不必把 0.2.2 不存在的服务写进 `inject`。Web 路由默认 `auth: 'required'` 且在 handler 之前直接写纯文本，`/skillhub` 显式 `auth: 'anonymous'` 以保留 JSON 错误。`tools.schemas()` 删除，列表改走 `tools.getAll()`，缺失时回退 `schemas()`。客户端 `INLINE_SAFE` 与 `packages/client/tsdown.client.ts`（tag `dsh-v0.3.0-rc.1`）对齐。`useAnchoredPosition` 仍不在 primitives 导出中，继续使用本地 shim。

## 1.0.10

### 兼容

- 适配 DeepSeek Harness **0.2.2-rc.5**（兼容 0.2.2-rc.1+）：`engines.dsh` 与全部 `@deepseek-ai/dsh-*` peer/devDependencies 范围从 `>=0.2.1-rc.1 <0.2.2` 升到 `>=0.2.2-rc.1 <0.2.3-0`（与 dsh-ops 等已适配插件的范围写法一致，接受 0.2.2-rc.x 与稳定版 0.2.2，拒绝 0.2.1 及更早、0.2.3 alpha）。
- 预构建产物（`lib/dsh-skillhub.js`、`lib/client.js`）经核对无需重新编译：rc.3 前端内联模块表（`dsh-web-frontend/dist` 的 staticModules）仍包含 `@deepseek-ai/dsh-client-ui-primitives`、`@deepseek-ai/dsh-client-ui-slots`、react、react-dom，宿主侧 `dsh-skill` 的 `registerProvider`/`SkillProviderControl`、`dsh-host-webserver` 的 `register({kind:'prefix'})`、`agent/created` 事件、`scopeOf`、`settings.configure` 均未变；cordis 4.1.0 与 schemastery 3.19.0 落在原有 `^` 范围内。
- **修复 rc.3 前端崩溃**：`useAnchoredPosition` 在 0.2.2-rc.3 的宿主内联 `dsh-client-ui-primitives` 模块中被移除（仅剩 `useAnchoredMaxHeight`），预构建客户端从模块表取到 `undefined` 并在胶囊挂载时抛错，导致设置页与输入框上方入口整体消失。修复：新增本地移植 `src/client/use-anchored-position.ts`（逐字移植 0.2.1 实现与 `overlayTopMargin` 助手），入口改用本地实现；`lib/client.js` 同步注入等价 shim，调用点不再依赖宿主导出。其余 14 个 primitives 导入（Button/Input/Menu/Pill/Tag/Toast/Tooltip/各图标/writeClipboard）在 rc.3 均保留，无需改动。
- 版本号升为 `1.0.10` 以区别上游 1.0.9；README 徽标、版本对照表、构建说明同步更新。

## 1.0.9

### 修复

- 对话里的技能面板在 Skills 与 MCP 之间切换时，整个弹出框的高度保持不变。弹出框按视口定高（单行工具栏时列表区仍是 `min(480px, 60vh)`），Skills 的搜索行和窄屏下多出来的工具栏行都改占列表空间，不再把外框撑高或压矮。内容超出时在列表内滚动；设置页仍按内容高度排。

## 1.0.7

### 修复

- 修复 Windows/Linux 下技能面板半透明看不清：`.menu` 只画了约 50% 透明度的 `--dsw-specific-menu` 底色，macOS 靠系统毛玻璃撑着没暴露。改为独立的 `::before` 材质层承载 `backdrop-filter`（与官方 MenuSurface 同一做法），不再依赖原生 vibrancy。
- 修复 Windows 下无管理员权限安装失败：`hub.install` 的目录链接改用 junction（不需要管理员/开发者模式）。
- 测试套件 Windows 移植性：ESM 动态导入绝对路径改走 `pathToFileURL`、`pnpm` 在 win32 用 `pnpm.cmd`、probe 的 symlink 改 junction、README 断言对齐 1.0.6。

### 说明

- 插件市场（awesome-dsh-plugin 目录）中 `dsh-skillhub` 条目此前指向第三方 fork `vonweller/dsh-skillhub`（已分叉、停在 0.2.1），从市场安装拿不到本仓库代码——这是"装上后界面完全没有入口"类反馈的最可能根因。已提交目录 PR 将本仓库单独列出；市场安装请认准 `aa2246740/dsh-skillhub`。

## 1.0.6

- 发布通道切换为 npm Trusted Publishing（OIDC），推 `v*` tag 即发布；无功能变化。

## 1.0.5

- 修复 npm 包安装成功但 `skill&mcp` 页面缺失：包名、bundle 模块名和前端注册名统一为 `@aa2246740/dsh-skillhub`，GitHub 与 npm 使用同一份产物。
- 安装说明补充桌面端「立即启用」步骤，避免把已安装误认为已启用。
- 安装不再使用 npm 别名；旧用户通过插件管理器移除旧项后迁移，沿用 `$DSH_HOME/skillhub/` 中的开关数据。
- 打包前检查三处名称一致，阻止发布缺失前端入口的产物；增加官方 RC2 加载器回归。
- 客户端构建从包名生成注册 ID，并通过 DSHX 外部构建器读取目标平台模块表。

## 1.0.4 补全刷新

- 技能开关保存后，通过公开的 Loader/Fiber 生命周期重新挂载官方技能补全客户端，清除其会话目录缓存；不刷新整个页面，不重启 Host，也不修改官方代码。
- 增加“刷新 / 补全”手动入口；通过 BroadcastChannel 通知其他窗口。刷新失败时区分已保存的开关与尚未更新的补全。
- 使用 RC2 的真实 Cordis、Loader、输入触发器和官方技能客户端构建产物，验证旧缓存复现、同会话启停、多会话隔离、重复通知合并及 SkillHub 自身热加载的监听清理。

## 1.0.4

### 兼容

- 开发依赖钉在官方 `@deepseek-ai/dsh-*@0.2.0-rc.1`（tag `dsh-v0.2.0-rc.1`，SHA `4878cdabd87d4041bdaff61d04c966883b9fd07a`）。`@deepseek-ai/dsh-*` peer 范围改为 `>=0.2.0-rc.1 <0.2.1`，与 DSHX 0.9.2 对 `@deepseek-ai/dsh` 的范围相同。该范围接受 `0.2.0-rc.1` 与稳定版 `0.2.0`，拒绝 `0.2.0` alpha，也拒绝 `0.1.7-rc.2`。
- 客户端内联白名单与平台模块表与该 tag 的 `packages/client/tsdown.client.ts` `INLINE_SAFE`、`packages/client/web/src/platform.ts` 一致；表达式相对 `dsh-v0.1.7-rc.2` 没有变化。
- Cordis 仍是 `4.0.4`，Schemastery 仍是 `3.18.4`。

## 1.0.3

### 兼容

- 开发依赖钉在官方 `@deepseek-ai/dsh-*@0.1.7-rc.2`（tag `dsh-v0.1.7-rc.2`，SHA `477b4f420553e8a52c2fbccc464d7561b239c443`）。peer 范围仍是 `>=0.1.7-rc.1 <0.1.8`：接受 `0.1.7-rc.2`，拒绝 `0.1.7` alpha。
- 客户端内联白名单与该 tag 的 `packages/client/tsdown.client.ts` `INLINE_SAFE` 对齐，补上 `@deepseek-ai/dsh-api-workspace-controller/default-workspace`。平台模块表没有变化。
- Skill 注册、设置页 `settings.section`、composer `conversation.input.left` 的 `sessionId` / `useSessions`，以及现用图标名在 rc.2 上保持可用。rc.2 的 Button 改为 forwardRef、Menu/Tooltip 增加可选 shortcut，现有调用不需要改参数。

## 1.0.2

### 兼容

- 官方 DeepSeek Harness 依赖范围改为 `>=0.1.7-rc.1 <0.1.8`（tag `dsh-v0.1.7-rc.1`）。npm 默认 semver 不会让 `^0.1.5-rc.3` 接受 `0.1.7-rc.1`。同一范围拒绝 `0.1.7-alpha`。
- 设置页不再调用已删除的 `settings.installSection`。`enabled` 是 profile 里的 volatile 字段，设置里改完立刻落盘，下次 Host 加载时生效。
- 客户端图标改用 rc.1 的字重命名（`IconSkillOutlineRegular` 等），尺寸仍由 `size` 指定。
- `settings.section` 与 composer 的 `sessionId` / `useSessions` 改由 `@deepseek-ai/dsh-client-ui-settings` 和 `@deepseek-ai/dsh-client-ui-session` 声明，并加入 `dsh.client.inject`。
- 开发依赖里的 Cordis 钉在 `4.0.4`，Schemastery 钉在 `3.18.4`，与 rc.1 宿主一致。

## 1.0.1

### 兼容

- 官方 DeepSeek Harness 依赖范围改为 `^0.1.5-rc.2`。npm 会接受 `0.1.5-rc.3`，不会接受 `^0.1.2-rc.1` 下的 `0.1.5-rc.3`。
- 开发依赖钉在 `@deepseek-ai/dsh-*@0.1.5-rc.3`（tag `dsh-v0.1.5-rc.3`）。不面向 `0.1.7-alpha`。

## 1.0.0

首个正式版。

### 功能

- 列出磁盘上已有的 Skills：`~/.agents/skills`（Agent 目录）与 `$DSH_HOME/skills`（DSH 目录）。
- 三层作用范围开关：全局 / 本项目 / 本对话；设置页管全局，composer 面板管项目与对话。
- 开关传导语义：
  - 全局操作同步该技能到所有项目和对话，覆盖旧值（重复设同值也同步）。
  - 项目操作只同步本项目内的对话，不影响其他项目。
  - 对话操作只改自己；之后相关的上层操作会再次传导。
  - 新建项目、对话继承上层当前状态。
- 不安装、不复制、不删除 skill 文件；关闭只是不进目录，文件保留。
- 插件自己注册的技能（含 Resume 斜杠命令）不受 SkillHub 管理。
- MCP 页签：按服务控制模型可见的 MCP 工具，与技能共用同一套传导规则。
- 界面只显示当前开关：无覆盖徽标、无恢复继承控件。
- 切换作用范围时保持列表渲染，无骨架屏闪烁。
- 开关提示 toast：开启时提示 `/` 自动补全需刷新页面；关闭时说明本会话已载入内容不受影响，新开对话彻底生效。
- 中英文文案；页面与弹层两种界面。

### 存储

- `$DSH_HOME/skillhub/`：`global.json`、`projects/<hash>.json`、`sessions/<id>.json`，MCP 另存 `mcp-*.json`；`propagation-clock.json` 分配持久递增操作顺序。
- 可见性文档兼容 version 2，增加可选 `defaultRevision`、`gateRevisions`；旧配置保持原值，下一次上层操作自然传导。

### 许可

MIT
