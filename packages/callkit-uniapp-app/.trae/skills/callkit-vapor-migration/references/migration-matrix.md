# 迁移文件矩阵与骨架

配套 [SKILL.md](../SKILL.md) 使用。行数与路径以当前工作区为准，改动前重新核对。

## 1. 组件矩阵

| 组件 | nvue 职责 | uvue 动作 | 主要依赖 | 验收点 |
|---|---|---|---|---|
| `em-call-video-view` | 包装 `agora-video-view`，代理 bind/unbind/拖动 | 先迁移，作为其它组件的样板 | `agora-video-view.uvue` | 本地/远端绑定、圆角、拖动 |
| `agora-call-icon` | 纯展示 | 直接改 uvue | 无 | 图标与状态切换 |
| `em-call-stage` | 对外编排、权益、铃声、预览、事件桥 | 第二个迁移 | `call-ui` composable、RTC facade | 呼叫/接听/挂断全链路 |
| `agora-call-one-to-one` | 一对一通话页 | 第三个迁移 | composable、RTC、视频组件 | 主画面/小窗/控制栏 |
| `agora-call-group` | 群聊通话页 | 最后迁移 | composable、RTC、视频组件 | 多路画面、成员列表 |

## 2. 共享层拆分

可直接复用（Vapor script 产物是 JS，支持 js/ts/npm）：

- `src/ui/callUiBridge.ts`
- `src/ui/callStageHost.ts`
- `src/core-adapter.ts`
- `src/rtc/AgoraAppRtcAdapter.ts`
- `src/im/SDK5IMConnectionAdapter.ts`
- `src/host/createCallKitHost.ts`
- `easemob-websdk`、`@easemob-community/callkit-core-v5`

需要新增：

- `composables/useCallUi.ts`：从 `mixins/call-ui.js` 抽出的组合式版本，仅供 uvue。
- `mixins/call-ui.js` 保留给 nvue，不要强行改成 uvue 写法。

拆分顺序：`props/emit 契约` → `state` → `computed` → `methods` → `生命周期`。纯函数优先下沉到 `src/`，避免 nvue、uvue、composable 三份。

## 3. uvue 组件骨架

```vue
<template>
  <view class="call-stage">
    <agora-video-view
      v-if="previewActive && !mediaReady"
      ref="previewVideo"
      :uid="0"
      render-mode="hidden"
      render-type="texture"
      @bind-error="onPreviewBindError"
    />
  </view>
</template>

<script setup>
  import { ref, computed, onUnmounted } from 'vue'
  import * as rtc from '@/uni_modules/em-agora-rtc-uts/index.js'

  const previewVideo = ref(null)
  const previewActive = ref(false)
  const mediaReady = ref(false)

  function onPreviewBindError(detail) {
    // uvue 下 detail 是 UTSJSONObject，直接读属性
    if (detail == null) return
    if (detail.code === -1001) return
    console.warn('[call-stage] 绑定失败', detail.code, detail.uid, detail.operation)
  }
</script>
```

注意：

- 蒸汽模式只支持组合式，不要写 `mixins`、`data()`、`methods`。
- 共享代码里不要出现 `UTSJSONObject`，否则 nvue 侧不可用。
- 组件引用优先 `ref` + `defineExpose` 的方法调用，和 nvue 的 `$refs` 习惯保持一致。

## 4. RTC 接入对照

nvue：

```js
import * as rtc from '../../../em-agora-rtc-uts/index.js'
// <agora-video-view :uid="0" renderMode="hidden" renderType="texture" />
```

uvue：

```js
import * as rtc from '@/uni_modules/em-agora-rtc-uts/index.js'
// <agora-video-view ref="videoRef" :uid="0" render-mode="hidden" render-type="texture" />
```

UVUE 的关键差异：

1. 标准组件 [agora-video-view.uvue](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-agora-rtc-uts/components/agora-video-view/agora-video-view.uvue) 只在 `uid > 0` 时自动 `bindVideo`；`uid=0` 的本地预览需要父组件在视图初始化后手动调用 `bindVideo(0)`，建议保留重试兜底。
2. 同一时刻只能有一个原生视图绑定 `uid=0`。独立预览和呼叫页主画面同时绑会黑屏并触发 `bind-error`；用 `mediaReady` / `shouldJoin` 做门控。
3. `bind-error` 在 uvue 是 `UTSJSONObject`；nvue 侧可能是 `event.detail`、Map 或 UTSJSONObject，兼容读取只放在 nvue 文件里。
4. 不要引用 `utssdk/app-*/index.vue`，蒸汽模式不支持兼容模式组件。

## 5. plus 替换清单

| 位置 | 现状 | 处理 |
|---|---|---|
| [em-call-stage.nvue#L132-L136](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue#L132-L136) | `plus.io.convertLocalFileSystemURL` | uvue 改用 uni-app x 文件/资源 API，或把铃声放 `static` 用相对路径 |
| [agora-call-one-to-one.nvue#L761-L766](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app/components/agora-call-one-to-one/agora-call-one-to-one.nvue#L761-L766) | 同上 | 同上 |

替换前在目标 HBuilderX 版本确认真实 API 名称，不要凭记忆写。

## 6. 平台声明与条件编译

平台声明：

```json
"uni-app-x": {
  "app": {
    "android": { "minVersion": "21" },
    "ios": { "minVersion": "16" },
    "harmony": "x"
  }
}
```

条件编译：

| 宏 | 用途 |
|---|---|
| `APP-PLUS` | uni-app App 端 |
| `UNI-APP-X` | uni-app x 项目（含蒸汽模式与 VDOM） |
| `VUE3-VAPOR` | 仅蒸汽模式（HBuilderX 5.0+） |
| `APP-NVUE` | 仅 nvue，不要用于 uvue |

## 7. 阶段验收

- P0 共享层：`npm run typecheck`、`npm test` 通过；nvue 真机通话不退化。
- P1 单组件：单个 uvue 在 uni-app x 下编译通过并可渲染。
- P2 全量：两端都能完成外呼、接听、挂断；权限、铃声、静音、切摄像头正常。
- P3 回归：无 `bind-error`；无双视图抢 Canvas；前后台切换画面可恢复。

## 8. 已知坑

1. 蒸汽模式不支持 mixin/选项式 → uvue 全部 `<script setup>`。
2. 兼容模式 UTS 组件在蒸汽模式不可用 → RTC 必须走标准组件。
3. 两个视图绑同一 `uid` → 黑屏；门控条件参考 `previewActive && !mediaReady`。
4. nvue 的 iOS `bind-error` payload 是 Map/事件对象，读取要兼容；uvue 直接用 `UTSJSONObject`。
5. `plus.*` 在 uvue 不存在。
6. `.uvue` 不要 import `.nvue`；共享逻辑只走 `.ts`。
7. 不要为了共用把 nvue 改成 vue，原生视频视图在 webview 下不可用。
8. 市场插件源码默认不改；必须改时同步 demo 源并升版本。
