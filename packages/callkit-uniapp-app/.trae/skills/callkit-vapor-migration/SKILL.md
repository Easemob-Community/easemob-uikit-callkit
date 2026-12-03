---
name: callkit-vapor-migration
description: 指导 em-callkit-app 同时支持 uni-app nvue 与 uni-app x 蒸汽模式 Vapor 的改造。用于迁移评估、uvue 组件编写、共享逻辑拆分和跨端问题排查。不用于普通业务页面开发或非蒸汽的 UTS 全量迁移。
---

# CallKit 双端迁移（uni-app nvue + uni-app x 蒸汽模式）

把 [em-callkit-app](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app) 从单一 nvue 实现扩展到「uni-app nvue + uni-app x 蒸汽模式」双端。默认先审计、再拆共享层、最后逐个写 uvue，不直接大改。

## 适用与不适用

适用：双端兼容评估、uvue 组件编写、共享 TS 逻辑拆分、RTC 视频接入差异、跨端黑屏/事件排查。

不适用：普通业务页面开发；uni-app x VDOM（全量 UTS）迁移；与 CallKit UI 无关的插件改造。

## 硬约束

1. 蒸汽模式只支持 `.uvue` 页面/组件，且**只支持组合式 API**；选项式和 mixin 不可用。
2. 蒸汽模式 script 产物是 JS，支持 js/ts/uts 与 npm。`easemob-websdk`、`@easemob-community/callkit-core-v5` **不需要 UTS 化**。
3. 蒸汽模式**不支持 UTS 兼容模式组件**（`utssdk/app-*/index.vue`）。RTC 视频必须走标准模式组件 [agora-video-view.uvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-agora-rtc-uts/components/agora-video-view/agora-video-view.uvue)。
4. `.vue` 可以同时兼容两端；`.nvue` 只属于 uni-app。uni-app x 优先 `.uvue`，不存在时回退 `.vue`；uni-app 只认 `.vue` / `.nvue`。
5. `plus.*` 与 `APP-NVUE` 专有写法在 uvue 不存在。用 `UNI-APP-X`、`VUE3-VAPOR`、`APP-PLUS` 做条件编译。
6. 需要 HBuilderX 5.0+，并在 `manifest.json` 勾选蒸汽模式。
7. 现有 nvue 行为不得回退。共享层改动必须先让 nvue 通过回归。
8. 默认不改 `uni_modules/em-agora-rtc-uts` 的市场源码。确需修改时，同步原始 demo 源并升版本。

## 仓库事实

先复核，过期就更新本 skill 与 reference：

| 层 | 文件 | 行数 | 说明 |
|---|---|---|---|
| 入口 UI | [em-call-stage.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue) | 1099 | 对外编排、铃声、预览、CallKit 事件桥 |
| 通话页 | [agora-call-one-to-one.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/agora-call-one-to-one/agora-call-one-to-one.nvue) | 1683 | 一对一 |
| 通话页 | [agora-call-group.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/agora-call-group/agora-call-group.nvue) | 1057 | 群聊 |
| 基础组件 | [em-call-video-view.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-video-view/em-call-video-view.nvue) | 101 | 视频窗口包装 |
| 基础组件 | [agora-call-icon.nvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/agora-call-icon/agora-call-icon.nvue) | 71 | 图标 |
| UI 逻辑 | [mixins/call-ui.js](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/mixins/call-ui.js) | 647 | 选项式 mixin，蒸汽模式不可用 |
| 共享逻辑 | [callUiBridge.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/ui/callUiBridge.ts) | 936 | 可直接复用 |
| 共享逻辑 | [callStageHost.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/ui/callStageHost.ts) | 149 | 可直接复用 |
| 共享逻辑 | [core-adapter.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/core-adapter.ts) | 205 | 可直接复用 |
| RTC 适配 | [AgoraAppRtcAdapter.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/rtc/AgoraAppRtcAdapter.ts) | 502 | 需确认 uvue 下的导入方式 |
| IM 适配 | [SDK5IMConnectionAdapter.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/im/SDK5IMConnectionAdapter.ts) | 322 | JS SDK，蒸汽模式可直接用 |
| 宿主 | [createCallKitHost.ts](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/host/createCallKitHost.ts) | 301 | JS SDK，蒸汽模式可直接用 |
| 平台声明 | [package.json](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/package.json#L26-L61) | — | 目前只有 `uni-app`，无 `uni-app-x` |

审计命令：

```bash
cd uni_modules/em-callkit-app
grep -rn "plus\." --include="*.nvue" --include="*.js" --include="*.ts" .
grep -rn "mixins/call-ui" --include="*.nvue" --include="*.js" --include="*.ts" .
grep -rn "utssdk/app-\|utssdk/index" --include="*.nvue" --include="*.js" --include="*.ts" .
grep -rn "event.detail\|\.toMap()" --include="*.nvue" --include="*.js" --include="*.ts" .
```

## 分层策略

- **L1 共享逻辑**：`src/**/*.ts` 保持单份，两端复用；不要生成 `.uts` 副本。
- **L2 UI 外壳**：`.nvue` 保留；新增组合式 `.uvue`。不要为了共用把 nvue 改成 `.vue`（webview 里原生视频视图不可用，性能也会退化）。
- **L3 UI 逻辑**：`mixins/call-ui.js` 继续服务 nvue；新增 `composables/useCallUi.ts` 给 uvue。纯函数尽量下沉到 `src/`，避免逻辑三份。
- **L4 RTC 接入**：两端分别走兼容组件与标准组件，见下表。
- **L5 宿主**：`App.vue` / `main.js` → `App.uvue` / `main.uts`（属于 demo 层）。
- **L6 平台声明**：`package.json` 增加 `uni-app-x`，manifest 勾选蒸汽模式。

## RTC 接入差异

| 项 | nvue（uni-app） | uvue（蒸汽模式） |
|---|---|---|
| 视频组件 | `<agora-video-view>` 兼容模式（`utssdk/app-*/index.vue`） | [agora-video-view.uvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-agora-rtc-uts/components/agora-video-view/agora-video-view.uvue) 标准模式 |
| API 引入 | `from '../../../em-agora-rtc-uts/index.js'` | `from '@/uni_modules/em-agora-rtc-uts'` |
| bind-error payload | `event.detail`，iOS 可能是 Map 或 UTSJSONObject | `UTSJSONObject` 直接读属性 |
| 本地预览 | `uid=0`，同一时刻只能一个原生视图绑定 | 同左 |

## 实施步骤

### Step 0 审计

运行上面的 grep，产出：`plus` 调用清单、mixin 依赖清单、兼容组件引用清单、事件 payload 读取点。没有清单不要进入编码。

### Step 1 抽共享层

1. 先把 `call-ui.js` 里与平台无关的状态和计算抽到 `src/` 或 `composables/useCallUi.ts`。
2. 保持 nvue 组件对外 props / emit 契约不变。
3. 验收：`npm run typecheck`、`npm test` 通过，nvue 真机回归不退化。

### Step 2 写 uvue 组件

按依赖顺序逐个来：`em-call-video-view` → `agora-call-icon` → `em-call-stage` → `agora-call-one-to-one` → `agora-call-group`。

- 只用组合式 API，模板只用 uvue 支持的组件。
- CSS 用 ucss 子集，避免 web-only 选择器。
- 不要 import nvue 文件；共享代码只 import `.ts`。
- 事件处理按 uvue 的 `UTSJSONObject` 写，不要把 nvue 的 `event.detail` 兼容分支带进来。
- 验收：单组件在 uni-app x 下编译通过，能渲染。

### Step 3 接 RTC

- uvue 里改用标准组件与根模块导入。
- 确认没有引用兼容模式组件。
- 本地预览与呼叫页主画面**只能有一个**绑定 `uid=0`，否则抢 Canvas 黑屏。

### Step 4 宿主与平台声明

- [package.json](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/package.json#L26-L61) 的 `platforms.client` 增加：

```json
"uni-app-x": {
  "app": {
    "android": { "minVersion": "21" },
    "ios": { "minVersion": "16" },
    "harmony": "x"
  }
}
```

- manifest 首页勾选蒸汽模式。
- demo 层补 `App.uvue` / `main.uts`，`common/callkit.ts` 可直接复用。
- easycom 下确认 uvue 标准组件优先于 `.vue` 兼容组件。

### Step 5 验证

```bash
npm run typecheck
npm test
```

HBuilderX 分别编译 uni-app（Android/iOS）与 uni-app x 蒸汽模式；蒸汽模式建议 release 方式运行。

运行时清单：权限、本地预览、远端画面、前后台切换、静音、切摄像头、挂断、铃声、`bind-error` 日志、双视图不抢 Canvas。

## 常见坑

1. 蒸汽模式不支持 mixin / 选项式，必须 `<script setup>`。
2. 兼容模式 UTS 组件在蒸汽模式不可用，别引用 `utssdk/app-*/index.vue`。
3. 同一 `uid` 绑两个 `native-view` 会黑屏，只保留一个绑定者。
4. `plus.io.convertLocalFileSystemURL` 在 uvue 不可用，改用 uni-app x 的文件/资源 API。
5. nvue 的 `event.detail` / Map payload 不能直接搬到 uvue；vapor 下是 `UTSJSONObject`。
6. `.uvue` 不要 import `.nvue`；共享逻辑只走 `.ts`。
7. `VUE3-VAPOR` 条件编译需要 HBuilderX 5.0+，不要和 `APP-NVUE` 混用。
8. 不要为了“一套代码”把 nvue 降级成 vue。

## 交付要求

- 先给影响文件清单与阶段验收，再改代码。
- 分批交付：共享层 → 单个 uvue → 全量。
- 每次改动后跑 typecheck 与测试；nvue 端回归必须通过。
- 引用文件用 `file:///` 链接。
- 改市场插件要单独确认，并同步源与版本。

详细文件矩阵、组件骨架与迁移检查表见 [migration-matrix.md](references/migration-matrix.md)。
