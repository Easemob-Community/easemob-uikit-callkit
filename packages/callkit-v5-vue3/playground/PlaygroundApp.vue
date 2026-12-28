<template>
  <div class="page">
    <header class="header">
      <div>
        <h1>CallKit Vue3 V5 — 可视化验证</h1>
        <p class="hint">
          登录后即可使用单聊 / 群聊界面与真实 RTC。请用两个独立浏览器窗口、不同 userId 互拨。
        </p>
      </div>
      <div class="badges">
        <span class="badge">mode: {{ mode }}</span>
        <span class="badge">vue3: {{ vue3Version }}</span>
        <span class="badge">core: {{ coreVersion }}</span>
      </div>
    </header>

    <div class="row toolbar">
      <button @click="manageLogs('export')">导出日志</button>
      <button @click="manageLogs('clear')">清空日志</button>
      <span class="hint" role="status">{{ logStatus }}</span>
    </div>

    <section v-if="!client" class="card login">
      <div class="field">
        <label for="appKey">AppKey</label>
        <input id="appKey" v-model="form.appKey" placeholder="easemob#demo" />
      </div>
      <div class="field">
        <label for="userId">当前 userId</label>
        <input id="userId" v-model="form.userId" placeholder="hfp" />
      </div>
      <div class="field">
        <label for="token">用户 Token</label>
        <input id="token" v-model="form.token" type="password" placeholder="从环信控制台获取" />
      </div>
      <div class="field">
        <label for="agoraAppId">Agora AppId（可空，空则由 IM 服务端下发 token）</label>
        <input id="agoraAppId" v-model="form.agoraAppId" placeholder="留空使用服务端 getRTCToken" />
      </div>
      <div class="row">
        <button class="primary" :disabled="loggingIn" @click="login">
          {{ loggingIn ? '登录中…' : '登录并初始化' }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </section>

    <EasemobChatCallKitProvider
      v-else
      :chat-client="client"
      :agora-app-id="form.agoraAppId.trim() || undefined"
    >
      <div class="row toolbar">
        <span class="badge">已登录：{{ form.userId }}</span>
        <button @click="logout">退出登录</button>
      </div>

      <SignalingPanel />

      <EasemobChatSingleCall />
      <InvitationNotification />
    </EasemobChatCallKitProvider>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, shallowRef } from 'vue'
import { ChatClient } from 'easemob-websdk'
import { ChatManager } from 'easemob-websdk/managers/chat'
import { UserInfoManager } from 'easemob-websdk/managers/user-info'
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  InvitationNotification,
  callKitLogs,
  logger,
  VERSION as VUE3_VERSION,
  type SDK5ChatClient,
} from '../src/index'
import { VERSION as CORE_VERSION } from '@easemob-community/callkit-core-v5'
import SignalingPanel from './SignalingPanel.vue'

const STORAGE_KEY = 'callkit-v5-playground'

const mode = import.meta.env.MODE === 'dist' ? 'dist' : 'source'
const vue3Version = VUE3_VERSION
const coreVersion = CORE_VERSION

callKitLogs.setEnabled(true)
logger.info('[Playground] 启动', { vue3: vue3Version, core: coreVersion })
const logStatus = ref('本地记录最近 3000 条，可能包含用户 ID')

async function manageLogs(action: 'export' | 'clear') {
  try {
    if (action === 'clear') {
      if (!window.confirm('清空此站点所有账号的 CallKit V5 日志？')) return
      await callKitLogs.clear()
      logStatus.value = '日志已清空'
      return
    }
    if (!(await callKitLogs.download())) {
      logStatus.value = '暂无日志'
      return
    }
    logStatus.value = '已请求下载，请在分享前检查日志内容'
  } catch {
    logStatus.value = '操作失败，请检查浏览器是否允许使用 IndexedDB'
  }
}

function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    return {
      appKey: saved.appKey || '',
      userId: saved.userId || '',
      agoraAppId: saved.agoraAppId || '',
    }
  } catch {
    return { appKey: '', userId: '', agoraAppId: '' }
  }
}

const saved = loadConfig()
const form = reactive({
  appKey: saved.appKey,
  userId: saved.userId,
  agoraAppId: saved.agoraAppId,
  token: '',
})

const client = shallowRef<SDK5ChatClient | null>(null)
const loggingIn = ref(false)
const error = ref('')

async function login(): Promise<void> {
  error.value = ''
  if (!form.appKey.trim() || !form.userId.trim() || !form.token.trim()) {
    error.value = 'AppKey / userId / token 不能为空'
    return
  }

  loggingIn.value = true
  try {
    const nextClient = ChatClient.init({
      appKey: form.appKey.trim(),
      managers: [ChatManager, UserInfoManager],
    }) as unknown as SDK5ChatClient
    await nextClient.login({ userId: form.userId.trim(), token: form.token.trim() })

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        appKey: form.appKey.trim(),
        userId: form.userId.trim(),
        agoraAppId: form.agoraAppId.trim(),
      })
    )
    client.value = nextClient
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  } finally {
    loggingIn.value = false
  }
}

async function logout(): Promise<void> {
  const current = client.value
  // 先卸载 Provider（内部会 dispose core 与 RTC），再登出 SDK 客户端
  client.value = null
  form.token = ''
  try {
    await current?.logout()
  } catch (err) {
    console.warn('[playground] 登出失败', err)
  }
}
</script>

<style scoped>
.page {
  max-width: 1280px;
  margin: 0 auto;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 16px;
}
h1 {
  font-size: 18px;
  margin: 0 0 4px;
}
.hint {
  margin: 0;
  color: #667085;
  font-size: 13px;
}
.badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 999px;
  background: #e0e7ff;
  color: #3730a3;
  font-size: 11px;
  white-space: nowrap;
}
.card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px;
  background: var(--bg-soft);
}
.login {
  max-width: 420px;
}
.field {
  display: grid;
  gap: 4px;
  margin-bottom: 12px;
}
label {
  font-size: 12px;
  color: #475467;
}
input,
select,
textarea {
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-size: 13px;
  font-family: inherit;
  background: #fff;
}
input,
select {
  height: 34px;
}
textarea {
  padding: 8px 10px;
  min-height: 62px;
  resize: vertical;
}
.row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.toolbar {
  margin-bottom: 12px;
}
button {
  height: 34px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
}
button.primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
button.danger {
  color: var(--danger);
  border-color: var(--danger);
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.error {
  margin: 12px 0 0;
  color: var(--danger);
  font-size: 13px;
}
</style>
