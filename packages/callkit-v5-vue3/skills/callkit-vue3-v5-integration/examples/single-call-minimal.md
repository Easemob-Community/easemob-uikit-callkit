# 最小 1v1 单聊接入模板

本模板展示接入 `@easemob-community/callkit-vue3-v5` 单聊音视频所需的最小文件结构（严格遵循 `shallowRef`、父子组件拆分与安全登出顺序）。

## 1. `src/main.ts`

```ts
import { createApp } from 'vue'
import '@easemob-community/callkit-vue3-v5/style.css'
import App from './App.vue'

createApp(App).mount('#app')
```

## 2. `src/App.vue`（挂载 Provider 与自动显隐弹窗）

```vue
<template>
  <div v-if="!chatClient" class="login-box">
    <input v-model="appKey" placeholder="环信 AppKey（如 org#app）" />
    <input v-model="userId" placeholder="当前用户 userId" />
    <input v-model="token" type="password" placeholder="环信登录 Token" />
    <button :disabled="loading" @click="handleLogin">
      {{ loading ? '登录中...' : '登录 IM' }}
    </button>
  </div>

  <!-- 登录成功后挂载 Provider；内部异步装配完成后才会渲染插槽子组件 -->
  <EasemobChatCallKitProvider
    v-else
    :chat-client="chatClient"
    :get-user-info="getUserInfo"
  >
    <div class="header">
      <span>当前账号：{{ userId }}</span>
      <button @click="handleLogout">退出登录</button>
    </div>

    <!-- 必须在 Provider 子组件内使用 useCallKit() -->
    <SingleCallPanel :current-user-id="userId" />

    <!-- 通话 UI：自动显隐，切勿手写 v-if -->
    <EasemobChatSingleCall />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { ChatClient } from 'easemob-websdk'
import { ChatManager } from 'easemob-websdk/managers/chat'
import { UserInfoManager } from 'easemob-websdk/managers/user-info'
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  InvitationNotification,
  type SDK5ChatClient,
  type UserInfoProvider,
} from '@easemob-community/callkit-vue3-v5'
import SingleCallPanel from './components/SingleCallPanel.vue'

const appKey = ref('')
const userId = ref('')
const token = ref('')
const loading = ref(false)

// 必须使用 shallowRef，避免 Vue 深层 Proxy 破坏 SDK5 ChatClient 实例
const chatClient = shallowRef<SDK5ChatClient | null>(null)

const getUserInfo: UserInfoProvider = async (userIds) => {
  const client = chatClient.value
  if (!client?.userInfoManager || !userIds.length) return []
  const list = await client.userInfoManager.getUserInfoByAttribute({
    userIds,
    attributes: ['nickname', 'avatarUrl'],
  })
  return list.map((u) => ({
    userId: u.userId,
    nickname: u.nickname,
    avatarUrl: u.avatarUrl,
  }))
}

async function handleLogin() {
  if (!appKey.value || !userId.value || !token.value) return
  loading.value = true
  try {
    const client = ChatClient.init({
      appKey: appKey.value.trim(),
      managers: [ChatManager, UserInfoManager],
    }) as unknown as SDK5ChatClient

    await client.login({
      userId: userId.value.trim(),
      token: token.value.trim(),
    })
    chatClient.value = client
  } finally {
    loading.value = false
  }
}

async function handleLogout() {
  const current = chatClient.value
  // 先置空 chatClient 触发 Provider 销毁 core 与 RTC，再登出 SDK
  chatClient.value = null
  await current?.logout()
}
</script>
```

## 3. `src/components/SingleCallPanel.vue`（在子组件内调用 `useCallKit`）

```vue
<template>
  <div class="call-panel">
    <input v-model="peerUserId" placeholder="输入对方 userId" />
    <button @click="startCall('video')">视频通话</button>
    <button @click="startCall('audio')">语音通话</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useCallKit } from '@easemob-community/callkit-vue3-v5'

const props = defineProps<{ currentUserId: string }>()
const peerUserId = ref('')
const kit = useCallKit()

onMounted(() => {
  // 可选：预先注入本人资料，外呼和接听时会自动随信令携带给对端
  kit.setUserInfo(props.currentUserId, {
    nickname: `用户_${props.currentUserId}`,
  })
})

async function startCall(type: 'audio' | 'video') {
  const target = peerUserId.value.trim()
  if (!target) return
  await kit.call({ targetUser: target, type })
}
</script>
```
