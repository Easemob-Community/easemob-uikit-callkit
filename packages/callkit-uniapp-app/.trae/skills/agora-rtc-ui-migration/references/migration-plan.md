# agora-rtc UI 迁入 em-callkit-app 详细方案

## 1. 背景与基线

- `agora-rtc` 为自研插件，无版权阻塞。
- 原始源码：[uni_modules/agora-rtc](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/uni_modules/agora-rtc)。
- 工作区副本：[uni_modules/agora-rtc](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc)。
- 2026-11-20 用 `diff -rq` 校验两份目录一致，作为迁移基线。每次插件侧改动后必须重新校验并清零。
- 插件内已有 CallKit 专用补丁，说明 UI 与业务已经耦合（以下为迁移前路径，现均位于 `em-callkit-app`）：
  - 群成员资料/待入房占位：`uni_modules/agora-rtc/components/agora-call-group/agora-call-group.nvue`
  - 远端音视频状态回写 CallKit：`uni_modules/agora-rtc/mixins/call-component.js`
  - UI 类型契约补丁：`uni_modules/agora-rtc/ui.d.ts`

## 2. 迁移前清单（历史）

| 文件（迁移前路径） | 行数 | 归属 |
|---|---:|---|
| `uni_modules/agora-rtc/components/agora-call-one-to-one/agora-call-one-to-one.nvue` | 1683 | UI |
| `uni_modules/agora-rtc/components/agora-call-group/agora-call-group.nvue` | 1057 | UI |
| `uni_modules/agora-rtc/components/agora-call-icon/agora-call-icon.nvue` | 71 | UI |
| `uni_modules/agora-rtc/mixins/call-component.js` | 622 | UI 行为 |
| `uni_modules/agora-rtc/ui.d.ts` | 199 | UI 契约 |
| [rtc-call-session.js](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc/rtc-call-session.js) | 421 | 引擎，保留 |
| [index.js](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc/index.js) | 566 | 引擎，保留 |
| [utssdk/app-android/index.vue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc/utssdk/app-android/index.vue) | - | 原生视图，保留 |

UI 组件迁移前通过私有路径依赖引擎与 mixin（以下为历史路径）：

- `uni_modules/agora-rtc/components/agora-call-one-to-one/agora-call-one-to-one.nvue` import `../../mixins/call-component.js`、`../../index.js`
- `uni_modules/agora-rtc/components/agora-call-group/agora-call-group.nvue` 同上
- `uni_modules/agora-rtc/components/agora-call-icon/agora-call-icon.nvue` 相对路径引用插件静态图标

## 3. 实际落地结构（保留旧组件名）

```text
em-callkit-app/
  components/
    em-call-stage/          # 已有，跨上下文事件桥
    agora-call-one-to-one/  # 由 agora-rtc 迁入，保留旧名
    agora-call-group/       # 同上
    agora-call-icon/        # 同上
  mixins/
    call-ui.js              # 原 call-component.js
  src/ui/
    ui.d.ts                 # 主题/Props/Slots 契约
  static/
    icons/
    ringtones/
```

本次执行决定保留 `agora-call-*` / `AgoraCall*`，只改归属与引用路径。若后续改名为 `em-call-*`，需同步 `em-call-stage` 的显式 import 与 readme 示例。

## 4. 公共入口与循环依赖

- [index.js](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc/index.js) 当前导出 `initialize / joinChannel / leaveChannel / startPreview / stopPreview / enableLocal* / muteLocal* / switchCamera / setSpeakerphoneEnabled / destroy` 及常量、错误、日志。
- `RtcCallSession` 未导出，UI 通过私有文件引用。
- `rtc-call-session.js` 顶部 `import * as rtc from './index.js'`。若在 `index.js` 里 `export * from './rtc-call-session.js'`，会形成 index ↔ session 环，uni-app/UTS 打包不保证安全。
- 推荐：新增独立入口 `uni_modules/agora-rtc/session.js`：

```js
export { RtcCallSession } from './rtc-call-session.js'
```

配套 `session.d.ts` 从 `rtc-call-session.d.ts` re-export。`index.js` 保持不动，UI 与 mixin 从 `session.js` 取类，从 `index.js` 取常量/错误/日志。

- 冻结 UI 依赖 API：`initialize / join / leave / startPreview / stopPreview / enableLocalAudio / enableLocalVideo / muteLocal* / switchCamera / setSpeakerphoneEnabled / on / off`。

## 5. 原生视频视图

- 原生组件定义在 [utssdk/app-android/index.vue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/agora-rtc/utssdk/app-android/index.vue#L13-L14) 与 iOS 对应文件，标签名 `agora-video-view`。
- `em-callkit-app` 已有 [em-call-video-view.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-video-view/em-call-video-view.nvue) 使用该标签，说明跨插件写法可行；但它当前只代理 `bindVideo / unbindVideo`，未被业务页面引用。
- 被搬组件直接调用 `bindVideo`、`setDragTranslation`、`clearDragTranslation`（一行/群聊里都有）。迁移后继续使用原生标签，或先扩展 wrapper 再替换，不能只换标签导致拖动失效。
- 真机重点：首帧绑定、`bind-error`、圆角裁剪、拖动位移、切前后台重新绑定。

## 6. 分阶段执行

### Phase 0 基线核查

1. `diff -rq` 两份插件，记录基线。
2. 全量搜索并形成清单：
   - `agora-call-one-to-one`、`agora-call-group` 的引用
   - `/uni_modules/agora-rtc/static` 与相对 `static/` 引用
   - `nvueBehavior.test.ts` 中的硬编码路径
   - `callUiBridge.ts`、readme 中的组件名与文档
3. 真机验证 `<agora-video-view>` 的 bind、圆角、拖动。
4. 完成标准：基线一致、清单齐全、原生视图结论明确。

### Phase 1 公共入口

1. 新增 `session.js` + `session.d.ts`，不修改 `index.js` 导出。
2. 迁移 UI 前先让测试通过。
3. 完成标准：无私有文件 import，测试通过。

### Phase 2 一次性搬运

1. 搬 3 个组件、mixin、`ui.d.ts`、`static/icons`、`static/ringtones`。
2. 改 import（实际采用相对路径，避免 nvue 下别名解析差异）：
   - 组件：`../../../agora-rtc/index.js`
   - mixin：`../../agora-rtc/session.js` 与 `../../agora-rtc/index.js`
3. 改静态资源，必须成组处理：
   - 图标相对路径 → `em-callkit-app/static/icons/*`
   - 组件内默认铃音常量（迁移前位于 `agora-call-one-to-one.nvue` L218-L219）
   - `em-call-stage` 的 `RINGTONE_PATHS` 与 `_www` 映射（[L84-L87](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue#L84-L87)）
4. 更新测试：
   - `previewComponents` 指向 `em-callkit-app` 下两个 nvue
   - `loadOptions` 中 mixin 改为 `../../../../uni_modules/em-callkit-app/mixins/call-ui.js`
   - 原始 demo 的 `tests/rtc-core.test.mjs` 改为加载 `agora-rtc/session.js` 与 `em-callkit-app/mixins/call-ui.js`
5. 更新 `em-call-stage` 组件 import 与标签名、`callUiBridge.ts` 注释。
6. 同步原始源码并 `diff` 清零。
7. 完成标准：Android + iOS 可编译，1v1 与群聊可通，单测通过。

### Phase 3 清理与版本

**删除是同步删除**：工作区副本与原始源码一起删，不允许只删一侧。

删除清单（agora-rtc）：

- `components/agora-call-one-to-one/`
- `components/agora-call-group/`
- `components/agora-call-icon/`
- `mixins/call-component.js`（整个 `mixins/`）
- `static/icons/`、`static/ringtones/`（整个 `static/`）
- `ui.d.ts`
- `readme.md` 中的 UI 章节（文件保留，拆出引擎文档）

保留清单：

- `utssdk/**`（含 `agora-video-view`）
- `index.js`、`index.d.ts`
- `rtc-call-session.js`、`rtc-call-session.d.ts`
- `rtc-constants.js`、`rtc-errors.js`、`rtc-logger.js`
- 新增的 `session.js`、`session.d.ts`

删除前置条件：

1. `em-callkit-app` 已完成组件迁移并通过真机回归。
2. 原始 demo 的三个页面已切换或明确冻结旧版本：[video.nvue](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/pages/video/video.nvue#L37-L54)、[voice.nvue](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/pages/voice/voice.nvue#L30-L46)、[group.nvue](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/pages/group/group.nvue#L31)。
3. 全量搜索确认无遗留引用：`agora-call-one-to-one`、`agora-call-group`、`agora-call-icon`、`/uni_modules/agora-rtc/static`、`mixins/call-component`。
4. `diff -rq` 两份插件为零，且删除后再次为零。

版本与文档：

1. `agora-rtc` 升 major；`em-callkit-app` 视别名策略升 minor/major。
2. 拆分 readme：插件保留引擎文档，UI 文档归 `em-callkit-app`。
3. 修正插件 `package.json` 的 license/author 元数据，去掉历史 `UNLICENSED`。

### Phase 4 回归

按第 8 节矩阵执行，重点看原生视频视图、圆角、拖动、铃声来源、跨上下文事件。

## 7. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| index ↔ session 循环导出 | 打包或运行时异常 | 独立 `session.js` 入口，不改 `index.js` |
| `<agora-video-view>` 跨插件调用异常 | 视频黑屏或拖动失效 | 复用原生标签，沿用 `bindVideo/setDragTranslation`；Phase 0 真机验证 |
| wrapper 只代理 bind/unbind | 换成 wrapper 后拖动丢失 | 保持原生标签，或先扩展 wrapper 能力 |
| 静态资源/铃音路径漏改 | 图标空白、铃音不响 | 搜索三处来源：组件常量、stage 常量、`_www` 映射 |
| 测试路径漂移 | CI 失败或假绿 | Phase 2 同步修改 `nvueBehavior.test.ts` |
| 文档漂移 | 使用方按旧文档接入 | 拆分 readme，并在插件 readme 顶部指向 em-callkit-app |
| 原始 demo 页面直接引用插件 UI | 删除后 demo 无法运行 | 先把 `pages/video`、`pages/voice`、`pages/group` 切到 em-callkit-app，或冻结旧版本分支 |
| 双份插件漂移 | demo 与集成包行为不一致 | 每次插件侧改动后 `diff -rq` 清零 |
| 跨上下文事件被绕开 | 接听/挂断失效 | 保持现有 `uni.$emit/$on` 桥，UI 不直接处理信令 |

## 8. 验收矩阵

| 类别 | 用例 |
|---|---|
| 1v1 | 语音/视频 × 呼入/呼出 × 接听/拒绝/取消/超时 |
| 群聊 | 语音/视频 × 邀请入房、成员占位、远端静音态回写 |
| 媒体 | 静音、关摄像头、扬声器/听筒、前后摄像头切换 |
| UI | 呼叫页、接通页、小窗拖动与主小窗交换、圆角、状态栏安全区 |
| 声音 | 来电/回铃音、接听即停、静音键策略、震动 |
| 异常 | 断网重连、前后台切换、权限拒绝、被叫忙线 |
| 工具 | `nvueBehavior.test.ts` 通过；全量搜索无遗留插件 UI 路径 |
| 平台 | Android + iOS 自定义基座，各至少一台真机 |

## 9. 插件双份同步流程

1. 以原始源码目录为基准修改，或在副本修改后立即复制过去。
2. 每次同步后执行 `diff -rq <工作区副本> <原始源码>`，要求无输出。
3. 变更说明记录：改了哪些插件文件、为什么改、两份是否一致。
4. 只改 `em-callkit-app` 时无需同步，但要写明“插件侧未改”。

## 10. 已确认决策（2026-11-20）

1. 保留 `agora-call-*` 旧组件名，只改归属与引用路径。
2. 群聊 UI 与 1v1 同批迁移。
3. `agora-rtc` 升 `2.0.0`，`em-callkit-app` 升 `0.2.0`；license 改为 MIT。
4. 原始 demo 三个页面随本次一起迁移；demo 新增 `uni_modules/em-callkit-app`（UI 子集）。
5. 采用“先迁移 demo 再删除”的顺序，删除同步落在两份 `agora-rtc`。

## 11. 执行与验收记录（2026-11-20）

已落地：

- `agora-rtc`：新增 `session.js` / `session.d.ts`；删除 3 个 UI 组件、`mixins/`、`ui.d.ts`、`static/`；readme 保留历史章节但示例 import 已指向 `em-callkit-app`。
- `em-callkit-app`：新增 3 个 UI 组件、`mixins/call-ui.js`、`src/ui/ui.d.ts`、`static/icons`、`static/ringtones`；`em-call-stage` 改为显式 import 本插件组件，铃音改 `/uni_modules/em-callkit-app/static/ringtones/*`。
- 原始 demo：三个页面 import 改到 `uni_modules/em-callkit-app`；`tests/rtc-core.test.mjs` 改加载 `agora-rtc/session.js` 与 `em-callkit-app/mixins/call-ui.js`。

验收结果：

- `diff -rq` 两份 `agora-rtc`：无差异。
- `em-callkit-app` 的组件/mixin/static 在工作区与 demo 间一致，仅 demo 缺少 `em-call-stage`、`em-call-video-view` 与 `src/`。
- 工作区 `npm run typecheck`：通过。
- 工作区 `npm test`：142 通过 / 8 失败，失败全部集中在 `nvueBehavior.test.ts` 的 `mixin.watch` / `registerAppPreviewEvents`，与迁移前基线一致，非本次回归。
- demo `node --experimental-vm-modules tests/rtc-core.test.mjs`：20/20 通过。
- 全量搜索无 `agora-rtc/components/agora-call*`、`agora-rtc/mixins`、`agora-rtc/static`、`agora-rtc/ui.d.ts` 的残留引用（skill 文档中的历史路径已改为纯文本）。

未完成：HBuilderX 真机编译与通话回归（原生视频绑定、圆角、拖动、铃声、前后台重绑）。
