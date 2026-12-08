# EmCallVideoView 原生视频

App 端底层原生声网视频渲染包装组件（`em-call-video-view`），封装 UTS 原生 `agora-video-view`，面向**不使用内置 `EmCallStage`、完全自绘 App 通话页面**（`rtcOwnership: 'adapter'`）的高级场景。

## 使用方式

仅在 `createUniappAppCallKit` 采用 `rtcOwnership: 'adapter'` 模式自建通话 UI 时显式导入使用：

::: code-group

```vue [uni-app x (.uvue)]
<script setup lang="ts">
import EmCallVideoView from '@/uni_modules/em-callkit-app-x/components/em-call-video-view/em-call-video-view.uvue'
</script>

<template>
  <!-- 本地画面固定 uid=0；远端画面传入正整数 uid -->
  <em-call-video-view :uid="0" :active="inCall" @bind-error="onBindError" />
</template>
```

```vue [传统 uni-app (.nvue)]
<script>
import EmCallVideoView from '@/uni_modules/em-callkit-app/components/em-call-video-view/em-call-video-view.nvue'

export default {
  components: { EmCallVideoView },
}
</script>

<template>
  <em-call-video-view :uid="0" :active="inCall" @bind-error="onBindError" />
</template>
```

:::

## 使用建议

| ✅ Do | ❌ Don't |
| --- | --- |
| 本地画面传 `:uid="0"`，且全应用同一时刻只挂载一个 `uid=0` 视图 | 在已挂载 `<em-call-stage>` 的页面外层再额外渲染 `<em-call-video-view :uid="0" />` |
| 挂断或切页前先将 `:active="false"` 解绑原生视图，再销毁 Session | 未解绑原生 Surface / Texture 直接销毁引擎导致残影或崩溃 |

## API

### Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `uid` | `number` | `0` | 声网数字用户 ID：本地摄像头预览固定为 `0`，远端用户为正整数 UID |
| `active` | `boolean` | `true` | 是否激活绑定；置为 `false` 时主动解绑底层原生视频视图 |

### Events

| 事件名 | 参数 | 说明 |
| --- | --- | --- |
| `bind-error` | `detail: unknown` | 原生视图绑定失败（如引擎未就绪或重复绑定）时触发 |
