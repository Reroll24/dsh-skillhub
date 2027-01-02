<div align="center">

# 🧩 dsh-skillhub

*为 [DeepSeek Harness (dsh)](https://github.com/deepseek-ai/deepseek-harness) 打造的本地技能与 MCP 服务统一开关管理插件*

已包含编译产物；普通使用无需 pnpm、本地构建或 DSHX。

> 本仓库是 [aa2246740/dsh-skillhub](https://github.com/aa2246740/dsh-skillhub) 的社区 fork，自 `1.0.12-fork.1` 起由 [Reroll24](https://github.com/Reroll24) 维护本 fork 的发布版本；上游项目与 npm 包仍由原作者独立维护。MIT 协议与上游署名保留。

[![GitHub Release](https://img.shields.io/badge/release-v1.0.12--fork.1-blue?style=flat-square)](https://github.com/Reroll24/dsh-skillhub/releases)
[![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-0.4.0--rc.2-4F46E5?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.4.0-rc.2)
[![License](https://img.shields.io/badge/license-MIT-yellow?style=flat-square)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/Reroll24/dsh-skillhub?style=flat-square)](https://github.com/Reroll24/dsh-skillhub/stargazers)

[特性亮点](#-特性) • [一键安装](#-安装) • [使用指南](#-使用说明) • [传导机制](#-开关传导规则) • [常见问题](#-常见问题)

</div>

---

## 📖 简介

**dsh-skillhub** 是专为 DeepSeek Harness 设计的本地技能与 MCP 统一开关管理面板。

它能自动扫描并列出磁盘上已有的所有 Skills（默认 `~/.agents/skills` 与 `$DSH_HOME/skills`；开启 `includeWorkspaceSkills` 后还包括当前工作区项目根的 `.dsh/skills` 与 `.agents/skills`）以及运行中的 MCP 工具服务，提供 **全局 (Global) / 本项目 (Project) / 本对话 (Chat)** 三层独立开关控制与智能向下传导能力。

无需手动修改配置，安装后自动挂载，纯可见性控制，绝不修改或删除任何原始磁盘文件。

---

## ✨ 特性

- ⚡ **一键即用**：严格遵循 DSH 官方 Bundle 规范，一行命令自动挂载，无需繁琐接线。
- 🗂️ **本地技能即插即用**：自动读取 Agent 目录与 DSH 目录技能，原生安全，不增删改磁盘文件。
- 🗃️ **工作区本地 skill（可选）**：开启 `includeWorkspaceSkills` 后，按 DSH 官方规则发现当前项目根的 `.dsh/skills`（`project-dsh`）与 `.agents/skills`（`project-agents`），在设置页按工作区查看、在输入框「技能」面板随手开关，仍不改写工作区文件。默认关闭，保持 ADR 0001 的“只管理用户安装目录”行为。
- 🎯 **三层作用范围**：全局设置机器默认值、项目管理工程级偏好、单对话按需微调，互不干扰。
- 🔄 **智能向下传导**：全局操作同步覆盖所有层，项目操作同步所属对话，对话临时覆盖，新会话自动继承。
- 🔌 **MCP 服务联动支持**：独立的 MCP 页签，按服务动态隐藏/暴露工具，进程常驻。
- 🎨 **原生细节融合**：切换作用范围时保留列表；开关保存后自动重新加载 `/` 技能补全，桌面端也无需刷新窗口。
- 🚀 **开箱即用**：发布分支（`fork/release` 及其 tag）已内置编译产物，用户端免装编译环境、免配置 `allowBuilds`。

---

## 📦 安装

支持 DeepSeek Harness **0.4.0-rc.1** 起的 0.4.0 线（实测 `0.4.0-rc.1` 与 `0.4.0-rc.2`，含正式版 0.4.0），并兼容 **0.3.0-rc.1** 起的 0.3.0 线与 **0.2.2-rc.1** 起的 0.2.2 线（含稳定版 0.2.2）。本 fork 自 `1.0.12-fork.1` 起不发布 npm 包，统一通过 GitHub tag 安装（`github:Reroll24/dsh-skillhub#fork-v1.0.12-fork.1`）；上游 npm 包 `@aa2246740/dsh-skillhub` 由上游作者独立发布与维护，与本仓库的 fork 发布无关。

**版本对照**（装错版本会被 DSH 在启动时整体拒绝，表现为「装了但完全没有入口」）：

| DSH 版本 | 可装的插件版本 |
|---|---|
| 0.4.0-rc.1、0.4.0-rc.2（0.4.0 线） | `1.0.12-fork.1`（本仓库适配版） |
| 0.3.0-rc.1、0.2.2-rc.x | `1.0.11`（本仓库适配版） |
| 0.2.0-rc.x ~ 0.2.1-rc.x | `1.0.4` ~ `1.0.9`（推荐最新 1.0.9） |
| 0.1.7-rc.x | `1.0.2`（1.0.4+ 不兼容） |
| 0.1.5 | `1.0.1` |

> 本 fork 自 `1.0.12-fork.1` 起通过 GitHub tag / Release 发布（tag 形如 `fork-v1.0.12-fork.1`）；表中 `1.0.11` 及更早版本仍位于上游 npm 包 `@aa2246740/dsh-skillhub`。

### DSH Studio 桌面 App（推荐）

打开 **设置 → 插件 → 添加插件**，在“包名或地址”中输入：

```text
github:Reroll24/dsh-skillhub#fork-v1.0.12-fork.1
```

桌面插件管理器会操作 Desktop profile；普通使用不需要 clone、构建或安装 DSHX。安装完成后点击 **「立即启用」**，或在插件列表打开该插件的启用开关。显示“已安装”但未启用时，设置里不会出现入口。启用后检查 `skill&mcp` 页面；若管理器明确提示需要重新打开应用，按提示完成。

### 从上游 @aa2246740/dsh-skillhub 迁移（含 1.0.4 及更早版本）

1. 在桌面 **设置 → 插件** 中移除旧的 `dsh-skillhub`、`@aa2246740/dsh-skillhub` 或其他旧安装项，不要同时保留上游包与本 fork 包。
2. 用上面的 GitHub 地址安装 `github:Reroll24/dsh-skillhub#fork-v1.0.12-fork.1`，并点击「立即启用」。不要使用 `dsh-skillhub@npm:...` 别名，也不要保留两份安装。
3. 检查设置中的 `skill&mcp` 页面和对话输入框上方的「技能」按钮。

技能和 MCP 开关仍保存在 `$DSH_HOME/skillhub/`，迁移不需要删除该目录，也不需要删除原始技能文件。

### Web CLI

```bash
dsh plugin --profile web add github:Reroll24/dsh-skillhub#fork-v1.0.12-fork.1
```

旧版 Web 用户先用 `dsh plugin --profile web remove dsh-skillhub` 移除旧别名项；若旧项使用带作用域的包名，则移除原包名（如 `@aa2246740/dsh-skillhub`）后再安装。以安装器返回的应用结果为准处理生效步骤。

Web 命令只作用于 `web` profile，不能给桌面 App 安装插件。

---

## 📖 使用说明

### 1. 全局管理（设置页）
打开 DSH **设置** → 找到 **`skill&mcp`** 页面：
- 浏览本机所有已安装的技能与 MCP 服务。
- 支持单个开关、文件夹/分组批量开关，以及右上角「全部开启 / 全部关闭」。
- 全局调整将作为所有项目与会话的默认生效值。

### 2. 项目与会话即时调控（输入框上方）
在对话输入框上方点击 **「技能」** 胶囊按钮：
- 弹出轻量快捷面板，自由切换 **「本对话」** 与 **「本项目」**。
- 支持快捷搜索技能、一键复制 `/<skill-name>` 命令。
- 切换无闪烁，调整后模型下一次回复立即按新配置生效。

### 3. 工作区本地 skill（可选，默认关闭）

在设置页 `skill&mcp` 的「设置」页签中开启「工作区本地技能」（对应 `includeWorkspaceSkills`，默认 `false`）后启用；也可在插件配置中直接设置该字段。开启后会按 DSH 官方 `@deepseek-ai/dsh-skill-filesystem` 的规则扫描当前工作区的项目级 skill：

| 来源 | 路径 |
|---|---|
| `project-dsh` | `<项目根>/.dsh/skills` |
| `project-agents` | `<项目根>/.agents/skills` |

- 项目根是当前工作目录向上最近的 `.git` 目录；没有 `.git` 时使用当前目录。格式为 `<name>/SKILL.md` 或 `<name>.md`，只扫描根目录直属一层。
- 设置页 `skill&mcp` 的技能列表中，在全局分类下方有独立的「项目技能」卡片，卡片标题栏内的「工作区」下拉框用于切换要查看的已登记工作区；该下拉框只影响这张卡片里的项目级 skill，原有 Agent 目录 / DSH 目录的个人技能不受影响。
- 输入框「技能」面板会自动显示**当前会话所在工作区**的项目级 skill，来源分组为「工作区 · .dsh/skills」与「工作区 · .agents/skills」。
- 优先级与 DSH 官方一致：`project-dsh` > `project-agents` > 自定义目录 > `user-dsh` > `user-agents`。同名副本各自保留独立开关：都开启时项目级胜出；关闭项目级但用户级仍开启时，自动改用用户级同名副本；全部关闭时不再对该名字提供可调用技能。
- 项目级开关仍保存在 `$DSH_HOME/skillhub/` 下，按项目作用域哈希隔离；不写入、不删除工作区里的任何 skill 文件。
- 未开启配置时完全不扫描工作区，行为与 1.0.11（ADR 0001）一致。

---

## ⚙️ 开关传导规则

| 操作层级 | 影响范围 | 说明 |
|---|---|---|
| **全局 (Global)** | 全局 + 所有项目 + 所有对话 | 统一设定基准，覆盖旧选项（重复设同值也同步） |
| **本项目 (Project)** | 当前项目 + 该项目下所有对话 | 仅作用于本项目，不影响其他项目及其会话 |
| **本对话 (Chat)** | 仅当前对话 | 临时调整，不影响其他会话 |
| **新建继承** | 自动向下继承 | 新建项目继承全局状态；新开会话继承所属项目状态 |

---

## 🔄 升级与卸载

桌面端在 **设置 → 插件** 中升级或卸载。首次从旧包名迁移时，按上面的迁移步骤操作。

Web 用户使用：

```bash
# 更新
dsh plugin --profile web add github:Reroll24/dsh-skillhub#fork-v1.0.12-fork.1

# 卸载
dsh plugin --profile web remove @reroll24/dsh-skillhub
```

---

## ❓ 常见问题

<details>
<summary><b>Q: 安装后刷新页面没有出现插件功能？</b></summary>

A: 先按上面的**版本对照**确认插件版本与 DSH 版本匹配——不匹配时 DSH 会在启动时整行拒绝该插件，界面上什么都看不到，重启也不会恢复。再确认安装到了当前使用的 Desktop 或 Web profile（第三方启动器的「整合包」默认装进独立 profile，需要切到那份 profile 运行），并且已点击「立即启用」或打开插件开关（部分启动器在插件报错后会自动关闭开关，升级 DSH 后需手动重新打开），再查看插件管理器的加载结果。npm 1.0.4 的包名与前端注册名不一致，即使用旧说明中的别名安装，DSH 也可能跳过前端入口。请按迁移步骤移除旧项，直接使用 `github:Reroll24/dsh-skillhub#fork-v1.0.12-fork.1`。若仍缺少入口，请提供 DSH 版本、安装地址及管理器错误文字；反复刷新不会修复包名错误。
</details>

<details>
<summary><b>Q: 为什么开启了某个 Skill，输入框输入 <code>/</code> 没有立刻补全？</b></summary>

A: SkillHub 保存开关后，会通过官方 Cordis 生命周期重新挂载技能补全插件，清掉其旧目录缓存。重新打开 `/` 即可看到新列表，不需要 Cmd+R、F5 或重启桌面端。也可点击技能面板右上角“更多操作 → 刷新 / 补全”手动重试。模型下一次请求使用新设置；已经读入历史的技能正文不会被删除。
</details>

<details>
<summary><b>Q: 关闭某个 Skill 后，为什么当前会话模型似乎还记得？</b></summary>

A: 关闭技能会立刻阻止后续向模型提供该技能的定义，但如果此前该技能的内容已经被读取进当前对话的上下文历史中，该轮会话中已读内容不会被篡改。新开一个会话即可彻底清空。
</details>

---

## 开发与发布检查

源码构建已内置独立构建脚本（`tools/client-build.js`），本地构建与常规测试无需 `DSHX_HARNESS`；仅运行可选的真实宿主集成测试时需要 `DSHX_HARNESS` 指向官方 `dsh-v0.4.0-rc.2` checkout。

```bash
pnpm install --frozen-lockfile --ignore-workspace --config.auto-install-peers=false
pnpm test
pnpm pack
```

`prepack` 校验包名、bundle 模块名和编译后的前端注册名；不一致时拒绝打包。发布时直接使用这个包，不要再改写包名。隔离加载回归运行方式见 `tests/package-loader-runtime.test.mjs`。

## 维护说明

本仓库是 [aa2246740/dsh-skillhub](https://github.com/aa2246740/dsh-skillhub) 的 fork，fork 版本自 `1.0.12-fork.1` 起由 Reroll24 维护；上游仓库及其 npm 包由原作者独立维护，与本仓库无关。`main` 跟踪上游镜像，`fork/release` 承载本 fork 的包名、发布配置与私有 UI 改动；上游兼容性修复通过 rebase 同步，可复用的功能优先提交上游。

## 📄 License

MIT © [aa2246740](https://github.com/aa2246740)；fork 维护：[Reroll24](https://github.com/Reroll24)
