# AI 集成（Skills）

CallKit 除提供组件库、插件与本文档外，还在三个端侧发布包中内置了标准 **Agent Skills**（静态知识包与可复制工程模板），让 AI 编程助手（Antigravity、Claude Code、Cursor、Codex、Qoder 等）能够按规范自动完成环境预检、已有 `ChatClient` 连接复用、通话页事件桥落地与原生权限配置。

## Skills 清单

| 目标工程 | Skill 名称 | 随包位置 / 安装入口 |
| --- | --- | --- |
| **Vue 3 Web** | `callkit-vue3-v5-integration` | `npx callkit-v5-skill`（或 `node_modules/@easemob-community/callkit-vue3-v5/skills/`） |
| **uni-app x App** | `em-callkit-app-x-integration` | `uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/` |
| **传统 uni-app App** | `em-callkit-app-integration` | `uni_modules/em-callkit-app/skills/em-callkit-app-integration/` |

## Vue 3 Web Skill

### 安装

安装 `@easemob-community/callkit-vue3-v5` 后，在项目根目录执行内置 CLI 同步到 AI 工具的技能目录：

::: code-group

```bash [默认 (.agents/skills)]
npx callkit-v5-skill
```

```bash [全部主流工具 (--all)]
npx callkit-v5-skill --all
```

```bash [安装前从仓库直接拉取]
npx skills add Easemob-Community/easemob-uikit-callkit --skill callkit-vue3-v5-integration
```

:::

### 内容结构

```text
skills/callkit-vue3-v5-integration/
  SKILL.md                        # 入口：5 步标准接入工作流 + 强制红线清单
  references/
    api-reference.md              # 组件 Props / useCallKit / 事件签名速查
    group-and-profile.md          # 群聊成员配合与三级资料补全详解
    troubleshooting.md            # 常见报错与排查手册
  examples/
    single-call-minimal.md        # 最小单聊接入模板
    full-integration.md           # 单聊 + 群聊 + 资料 + 话单完整模板
```

## uni-app x 与传统 uni-app Skills

### 安装

从 DCloud 插件市场导入 [`em-callkit-app-x`](https://ext.dcloud.net.cn/plugin?id=31215) 或 [`em-callkit-app`](https://ext.dcloud.net.cn/plugin?id=31217) 后，将其内置技能目录复制到宿主根目录 `.agents/skills/` 即可自动被 AI 识别：

::: code-group

```bash [uni-app x (em-callkit-app-x)]
mkdir -p .agents/skills && cp -R uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration .agents/skills/
```

```bash [传统 uni-app (em-callkit-app)]
mkdir -p .agents/skills && cp -R uni_modules/em-callkit-app/skills/em-callkit-app-integration .agents/skills/
```

:::

也可以在 AI 对话框中直接指定读取 `uni_modules/<插件名>/skills/<技能名>/SKILL.md` 执行接入。

### 内容结构

```text
skills/em-callkit-app(-x)-integration/
  SKILL.md                        # 入口：6 步环境预检、双模式 Host 识别、权限配置与禁止事项
  templates/
    host-standalone.ts            # 模式 A：createCallKitHost 一站式托管模板
    host-existing-client.ts       # 模式 B：复用已有 ChatClient 与用户资料缓存模板
    call.uvue / call.nvue         # 事件桥、群聊邀请、窗口切换与返回键处理
    overlay.nvue                  # 仅传统 uni-app，业务页的 subNVue 浮层
```
