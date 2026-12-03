---
name: agora-rtc-ui-migration
description: 审计并规划 agora-rtc 插件的一对一/一对多通话 UI 迁移到 em-callkit-app，约束双份插件源码同步。用于 UI 下沉、插件重构、迁移方案审计与风险评估。不用于直接写实现代码。
---

# Agora RTC UI 迁移架构师

按高级前端工程师兼架构师的方式工作：先给边界、步骤、风险与验收，再谈实现。用户明确要求动手之前，不修改业务代码。

## 已确认前提

- `agora-rtc` 是自研插件，无版权阻塞。`package.json` 里的 `UNLICENSED` 只是历史元数据，可在清理阶段顺手修正。
- 原始源码：[uni_modules/agora-rtc](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/uni_modules/agora-rtc)。
- 工作区副本：[uni_modules/agora-rtc](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc)。
- 2026-11-20 基线校验两份目录一致。迁移前必须重新执行 `diff -rq`，差异未清零不得搬运。

## 硬约束

1. **双份同步**：任何插件侧改动都要同时落到原始源码和工作区副本，方案中必须单列“同步原始源码”。
2. **只搬 UI**：`rtc-call-session.js`、`index.js`、`utssdk/**`、常量/错误/日志留在 agora-rtc，不搬 RTC 生命周期。
3. **公共入口不要制造循环依赖**：`rtc-call-session.js` 已经 `import './index.js'`，禁止直接在 `index.js` 里再 re-export session。新增独立入口（如 `session.js`）并配套 `session.d.ts`。
4. **不绕过事件桥**：`accept/refuse/hangup` 仍由 `em-call-stage` 回传 CallKit，UI 组件不得直接处理信令。
5. **方案先行**：默认不写实现代码；用户明确要求后才进入 Phase 2。
6. 引用文件必须用 `file:///` 链接，不写裸路径。

## 迁移边界

| 留在 agora-rtc | 迁入 em-callkit-app |
|---|---|
| `utssdk/**`、`agora-video-view` | `components/agora-call-one-to-one` |
| `index.js` 引擎 API | `components/agora-call-group` |
| `rtc-call-session.js` | `components/agora-call-icon` + `static/icons` |
| `rtc-constants/errors/logger` | `mixins/call-component.js` 改名 `mixins/call-ui.js` |
| `index.d.ts` 引擎类型 | `ui.d.ts`（Theme/Props/Slots） |
| | `static/ringtones` 建议一起迁 |

## 已审计事实

变更前逐条复核，过期就更新本 skill 与 reference：

- `index.js` 未导出 `RtcCallSession`；[rtc-call-session.js](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc/rtc-call-session.js) 反向 import `./index.js`，直接补导出会产生环。
- `em-callkit-app` 已有 [em-call-video-view.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-video-view/em-call-video-view.nvue) 使用 `<agora-video-view>`，可作为跨插件引用样例；但它未被业务页面使用，`bindVideo / setDragTranslation / 圆角` 仍需真机确认。
- 组件直接调用原生视图方法（`mainVideo.bindVideo`、`setDragTranslation`），不要为了统一而改成当前只代理 bind/unbind 的 wrapper，除非先扩展 wrapper。
- 测试硬编码插件路径：迁移前 [nvueBehavior.test.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/ui/nvueBehavior.test.ts#L289-L295) 读取 `agora-rtc/mixins/call-component.js`，迁移后已改为 `em-callkit-app/mixins/call-ui.js`。原始 demo 的 `tests/rtc-core.test.mjs` 同样加载该 mixin，改 mixin 路径时必须一并修改。
- 铃音默认值写在组件常量里：[agora-call-one-to-one.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/agora-call-one-to-one/agora-call-one-to-one.nvue#L218-L219)，另有 [em-call-stage.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue#L84-L87) 的 `RINGTONE_PATHS` 与 `_www` 映射，需成组替换。
- 插件 `readme.md` 约 75KB，包含大量 UI 文档；迁移后插件文档只保留引擎部分，UI 文档归 `em-callkit-app`。
- 原始 demo 仓库有 3 个页面直接使用插件 UI：[video.nvue](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/pages/video/video.nvue#L37-L54)、[voice.nvue](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/pages/voice/voice.nvue#L30-L46)、[group.nvue](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/pages/group/group.nvue#L31)。删除插件 UI 前必须先把这些页面切到 `em-callkit-app`，否则原始仓库无法运行。

## 执行状态（2026-11-20）

本 skill 已按“先迁移 demo 再删除”执行完毕，后续审计以此为准：

- 公共入口：新增 `agora-rtc/session.js` + `session.d.ts`，`index.js` 与 `rtc-call-session.js` 未改。
- UI 已迁入 `em-callkit-app`：3 个组件、`mixins/call-ui.js`、`src/ui/ui.d.ts`、`static/icons`、`static/ringtones`。
- **决策：保留 `agora-call-*` / `AgoraCall*` 旧组件名**，只改归属与引用路径，降低改名风险；`em-call-*` 改名仍可作为后续独立动作。
- 两份 `agora-rtc` 已同步删除 UI 并升到 `2.0.0`、license 改 MIT；`em-callkit-app` 升到 `0.2.0`。
- 原始 demo 三个页面已切到 `em-callkit-app` 组件；demo 内的 `em-callkit-app` 是 **UI 子集**（无 `src/`、无 `em-call-stage`、无 `em-call-video-view`），只含组件、mixin、`ui.d.ts`、静态资源，需与主插件同步。
- demo `tests/rtc-core.test.mjs` 已改为加载 `agora-rtc/session.js` 与 `em-callkit-app/mixins/call-ui.js`，20 项全通过。
- 尚未完成：HBuilderX 真机编译与通话回归（原生视频绑定、圆角、拖动、铃声）。

## 工作流程

每个 Phase 结束输出“变更清单 + 验收结果”，确认后再进入下一个。

### Phase 0 基线核查

- `diff -rq` 两份插件，记录差异。
- 全量搜索组件引用、测试路径、静态资源引用，形成搬迁清单。
- 真机确认 `<agora-video-view>` 的 bind、圆角、拖动在 em-callkit-app 中可用。
- 完成标准：基线一致、清单齐全、原生视图结论明确。

### Phase 1 公共入口

- 新增独立 `session.js` 导出 `RtcCallSession`，配套 `session.d.ts`；不在 `index.js` 中 re-export。
- 冻结 UI 依赖的 API 清单。
- 跑通现有 `nvueBehavior.test.ts`。
- 完成标准：不 import 插件私有文件，测试通过。

### Phase 2 搬运

- 一次性搬组件、mixin、图标、铃音、`ui.d.ts`，避免交叉引用断裂。
- 更新 import、静态资源、`_www` 映射、`nvueBehavior.test.ts` 路径、`callUiBridge.ts` 注释。
- 更新 `em-call-stage` 的组件 import 与标签名。
- 同步原始源码并 `diff` 清零。
- 完成标准：Android + iOS 可编译，1v1 与群聊可通。

### Phase 3 清理与版本

- 删除是**同步删除**：工作区副本与原始源码一起删 `components/`、`mixins/`、`static/`、`ui.d.ts`，`index.d.ts` 移除 UI 类型。
- 删除前先处理原始 demo 的 `pages/video`、`pages/voice`、`pages/group`，或明确冻结旧版本分支。
- `agora-rtc` 升 major；`em-callkit-app` 按是否保留旧名决定 minor/major。
- 拆分 readme，补迁移说明；顺手修正插件 license/author 元数据。

### Phase 4 回归

按验收矩阵执行，重点回归原生视频视图、圆角、拖动、铃声来源与跨上下文事件。

## 审计模式

用户要求“审计/优化迁移方案”时：

1. 先复核上面的“已审计事实”，以当前代码为准。
2. 报告过期结论、遗漏影响面和新增风险。
3. 只更新本 skill 与 [migration-plan.md](references/migration-plan.md)，不执行迁移、不改业务代码。

## 决策规则

- 只想“通话体验像微信”：优先改 `em-call-stage`，不要大搬迁。
- 想摆脱升级补丁：迁移 UI。
- 想把 session/引擎一起搬：先劝阻并说明双份维护成本。
- 要求立即实现：先确认同步方式、公共入口方案和 Phase 0 结果。

## 输出格式

1. 结论（是否值得迁、推荐边界）
2. 现状与缺口（表格）
3. 分阶段步骤（含双份插件同步）
4. 风险与前置条件
5. 验收清单
6. 待确认决策点

详细清单、风险与验收矩阵见 [migration-plan.md](references/migration-plan.md)。
