# Store 状态管理

CallKit 的通话状态由核心状态机 `@easemob-community/callkit-core-v5` 统一驱动，并在 Web 端与 App 端分别映射为只读响应式 Store 与可序列化视图桥接器。

## 状态分层关系

| 状态层 | 所在端 | 导出入口 | 核心职责 |
| --- | --- | --- | --- |
| **SingleCallStore** | Vue 3 Web | [`useSingleCallStore()`](/callkit/api/stores/use-single-call-store) | 1v1 通话状态、对端身份、格式化通话计时（`formattedCallDuration`）、本地与远端音视频开启态 |
| **GroupCallStore** | Vue 3 Web | [`useGroupCallStore()`](/callkit/api/stores/use-group-call-store) | 群通话会话信息、参与者实时列表（`participantList`）、布局模式与格式化计时（`formattedDuration`） |
| **GlobalCallStore** | Vue 3 Web | [`useGlobalCallStore()`](/callkit/api/stores/use-global-call-store) | 跨单群聊共享的三级用户/群组资料缓存、窗口最小化状态（`isMinimized`）与全局配置 |
| **CallUiBridge** | uni-app / uni-app x | `callkit.callUi` | 订阅 Core 事件并合并同步资料缓存，输出纯 JSON `CallViewProps` 快照推送给原生通话页 |

## 读取响应式状态示例（Web）

绝大多数发起、接听、静音和挂断动作应直接通过 [`useCallKit()`](/callkit/api/composables/use-callkit) 完成。当业务需要在自定义顶栏或侧栏展示「当前正在通话中 03:42」等实时 UI 时，可只读订阅对应 Store：

```vue
<script setup lang="ts">
import { computed } from 'vue'
import {
  useGlobalCallStore,
  useGroupCallStore,
  useSingleCallStore,
} from '@easemob-community/callkit-vue3-v5'

const singleStore = useSingleCallStore()
const groupStore = useGroupCallStore()
const globalStore = useGlobalCallStore()

const activeDuration = computed(() =>
  groupStore.isInGroupCall ? groupStore.formattedDuration : singleStore.formattedCallDuration,
)
</script>

<template>
  <div v-if="globalStore.isMinimized" class="call-status-pill">
    通话进行中 · {{ activeDuration }}
  </div>
</template>
```

## 状态修改原则

- **单向数据流**：所有通话生命周期与媒体开关变更必须经由 `useCallKit()`（Web）或 `host` / `em-callkit:action`（App）提交给 `CallKitCore`，禁止在业务组件中直接篡改 Store 内部字段。
- **跨账号自动重置**：当 Web `EasemobChatCallKitProvider` 的 `chatClient` 置空或 App 调用 `host.dispose()` 时，三个 Store 与资料缓存会自动清空并递增账号代际号，无需业务手动逐个 reset。
