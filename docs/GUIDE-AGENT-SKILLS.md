---
title: AI 辅助接入（Skills）
description: 使用 CallKit 各包内置的标准 Agent Skills，在 Antigravity、Claude Code、Cursor、Codex 等 AI 工具中一键完成音视频通话集成。
---

# AI 辅助接入（Skills）

`@easemob-community/callkit-vue3-v5`、`em-callkit-app-x` 与 `em-callkit-app` 均随包内置了标准的 **Agent Skill**（含分步环境预检、代码生成模板、已有 IM 连接复用方案与反模式自检清单），适用于 Antigravity、Claude Code、Cursor、Codex、Qoder 等主流 AI 编程助手。

借助内置 Skill，AI 助手会自动识别宿主项目是否已登录环信 `ChatClient`、自动校验平台与依赖版本、生成完整的通话页事件桥与原生权限配置，大幅避免手写接入时的常见踩坑。

## 三端内置 Skill 一览

| 适用工程 | Skill 名称 | 随包路径 / 安装工具 | 覆盖核心动作 |
|---|---|---|---|
| **Vue 3 (Web)** | `callkit-vue3-v5-integration` | `npx callkit-v5-skill` | 依赖与 `style.css` 检查、`shallowRef` 登录 `ChatClient`、根部挂载 `Provider`、三级用户资料补全与安全登出顺序 |
| **uni-app x (App)** | `em-callkit-app-x-integration` | `uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/` | Vapor/标准模式检查、双模式 Host 接入（独立托管或复用已有 `ChatClient`）、生成 `pages/call/call.uvue` 事件桥、`AndroidManifest.xml` 与 `Info.plist` 权限配置 |
| **传统 uni-app (App)** | `em-callkit-app-integration` | `uni_modules/em-callkit-app/skills/em-callkit-app-integration/` | Vue 3 App 预检、双模式 Host 接入、生成纯 JS `pages/call/call.nvue` 跨上下文事件桥、`manifest.json` `app-plus` 权限配置 |

---

## 1. Vue 3 Web 项目使用方式

### 方式一：安装 npm 包后通过内置 CLI 同步（推荐）

安装 `@easemob-community/callkit-vue3-v5` 后，直接运行包内自带的 `callkit-v5-skill` 命令，将 Skill 同步到项目根目录：

::: code-group

```bash [默认 (.agents/skills)]
npx callkit-v5-skill
```

```bash [同步到所有主流 AI 工具目录]
npx callkit-v5-skill --all
```

```bash [指定工具 (--claude / --cursor / --qoder)]
npx callkit-v5-skill --cursor
```

:::

### 方式二：安装依赖前从 GitHub 仓库直接拉取

```bash
npx skills add Easemob-Community/easemob-uikit-callkit --skill callkit-vue3-v5-integration
```

同步完成后，在 AI 编程助手中直接输入需求即可触发技能，例如：

> 帮当前 Vue 3 项目接入环信单聊与群聊音视频通话，复用现有的环信登录连接，并在通话结束后打印话单信息。

---

## 2. uni-app x 项目使用方式（`em-callkit-app-x`）

从 [DCloud 插件市场](https://ext.dcloud.net.cn/plugin?id=31215) 导入 `em-callkit-app-x` 后，Skill 与标准代码模板（`host-standalone.ts`、`host-existing-client.ts`、`call.uvue`）已位于 `uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/` 下。

### 方式一：复制到宿主项目级 `.agents/skills/` 自动激活

```bash
mkdir -p .agents/skills && cp -R uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration .agents/skills/
```

### 方式二：在对话中直接指定读取路径

在 AI 编程工具中直接发送以下指令：

> 请阅读 `uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/SKILL.md`，按照其中的步骤检查当前 uni-app x 工程并接入环信音视频通话。

---

## 3. 传统 uni-app 项目使用方式（`em-callkit-app`）

从 [DCloud 插件市场](https://ext.dcloud.net.cn/plugin?id=31217) 导入 `em-callkit-app` 后，Skill 与标准代码模板（`host-standalone.ts`、`host-existing-client.ts`、`call.nvue`）已位于 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/` 下。

### 方式一：复制到宿主项目级 `.agents/skills/` 自动激活

```bash
mkdir -p .agents/skills && cp -R uni_modules/em-callkit-app/skills/em-callkit-app-integration .agents/skills/
```

### 方式二：在对话中直接指定读取路径

在 AI 编程工具中直接发送以下指令：

> 请阅读 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/SKILL.md`，按照其中的步骤帮当前项目接入环信音视频通话并配置 `.nvue` 通话页。

> [!TIP]
> 两个 App 插件内置的 Skill 会自动扫描宿主代码中是否已经存在 `ChatClient.init`。如果宿主已经集成了环信 IM（如 `uniApp UIKit` 或自研聊天页），Skill 会自动选用 `host-existing-client.ts` 模板复用同一连接，避免重复登录导致同端互踢。
