<template>
  <div class="layout">
    <section class="card">
      <h2>单聊</h2>
      <div class="field">
        <label for="peer">对端 userId</label>
        <input id="peer" v-model="peer" placeholder="pfh" />
      </div>
      <div class="field">
        <label for="callType">通话类型</label>
        <select id="callType" v-model="callType">
          <option value="audio">语音</option>
          <option value="video">视频</option>
        </select>
      </div>
      <div class="row">
        <button class="primary" @click="startSingle">发起呼叫</button>
        <button @click="run('接听', kit.accept)">接听</button>
        <button @click="run('拒绝', kit.reject)">拒绝</button>
        <button @click="run('忙线拒绝', kit.rejectBusy)">忙线拒绝</button>
        <button class="danger" @click="run('挂断', kit.hangup)">挂断</button>
        <button @click="run('取消', kit.cancel)">取消</button>
      </div>

      <h2>媒体</h2>
      <div class="row">
        <button @click="kit.toggleAudio()">
          {{ state.audioEnabled ? '关闭麦克风' : '打开麦克风' }}
        </button>
        <button @click="kit.toggleVideo()">
          {{ state.videoEnabled ? '关闭摄像头' : '打开摄像头' }}
        </button>
      </div>

      <h2>群聊</h2>
      <div class="field">
        <label for="groupId">groupId</label>
        <input id="groupId" v-model="groupId" placeholder="群 ID" />
      </div>
      <div class="field">
        <label for="groupName">群名称（可空）</label>
        <input id="groupName" v-model="groupName" placeholder="测试群" />
      </div>
      <div class="field">
        <label for="members">邀请成员 userId（逗号或换行分隔）</label>
        <textarea id="members" v-model="membersText" placeholder="user1, user2" />
      </div>
      <div class="row">
        <button class="primary" @click="startGroup">发起群聊</button>
        <button @click="inviteMore">追加成员</button>
      </div>

      <h2>当前状态</h2>
      <pre class="state">{{ stateText }}</pre>
    </section>

    <section class="card">
      <div class="row log-head">
        <strong>事件日志</strong>
        <button @click="logs = ''">清空</button>
      </div>
      <pre class="log">{{ logs || '暂无事件' }}</pre>
    </section>
  </div>

  <EasemobChatMultiCall :group-id="groupId" :group-name="groupName" :members="members" />
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import type { CallKitEvent } from '@easemob-community/callkit-core-v5'
import { useCallKit, useCallKitCore, EasemobChatMultiCall, type GroupMember } from '../src/index'
import type { CallKitStateSnapshot } from '../src/index'

const kit = useCallKit()
const core = useCallKitCore()

const peer = ref('')
const callType = ref<'audio' | 'video'>('video')
const groupId = ref('')
const groupName = ref('')
const membersText = ref('')

const members = computed<GroupMember[]>(() =>
  membersText.value
    .split(/[,，\s]+/)
    .map((id) => id.trim())
    .filter(Boolean)
    .map((userId) => ({ userId }))
)

const tick = ref(0)
const state = computed<CallKitStateSnapshot>(() => {
  tick.value // 仅用于定时刷新时长展示
  return kit.getState()
})

const stateText = computed(() => JSON.stringify(state.value, null, 2))

// ─── 事件日志（core 事件全量） ───
const logs = ref('')
let logLines: string[] = []

function pushLog(message: string): void {
  logLines.push(`[${new Date().toLocaleTimeString()}] ${message}`)
  if (logLines.length > 100) logLines = logLines.slice(-100)
  logs.value = logLines.join('\n\n')
}

const unsubscribe = core.onCallEvent((event: CallKitEvent) => {
  pushLog(`${event.type}\n${JSON.stringify(event.payload ?? {}, null, 2)}`)
  tick.value++
})

const timer = window.setInterval(() => {
  tick.value++
}, 500)

onUnmounted(() => {
  unsubscribe()
  window.clearInterval(timer)
})

async function startSingle(): Promise<void> {
  const targetUser = peer.value.trim()
  if (!targetUser) {
    pushLog('发起呼叫:error 请填写对端 userId')
    return
  }
  try {
    await kit.call({ targetUser, type: callType.value })
  } catch (err) {
    pushLog(`发起呼叫:error ${String(err)}`)
  }
}

async function startGroup(): Promise<void> {
  if (!groupId.value.trim()) {
    pushLog('发起群聊:error 请填写 groupId')
    return
  }
  try {
    await kit.groupCall({
      groupId: groupId.value.trim(),
      groupName: groupName.value.trim() || undefined,
      participantIds: members.value.map((m) => m.userId),
      callType: callType.value,
    })
  } catch (err) {
    pushLog(`发起群聊:error ${String(err)}`)
  }
}

async function inviteMore(): Promise<void> {
  const ids = members.value.map((m) => m.userId)
  if (!ids.length) {
    pushLog('追加成员:error 请填写要追加的成员 userId')
    return
  }
  try {
    await kit.inviteMoreParticipants(ids)
  } catch (err) {
    pushLog(`追加成员:error ${String(err)}`)
  }
}

async function run(scope: string, action: () => Promise<void>): Promise<void> {
  try {
    await action()
  } catch (err) {
    pushLog(`${scope}:error ${String(err)}`)
  }
}
</script>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: 380px 1fr;
  gap: 16px;
  align-items: start;
}
@media (max-width: 960px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
.card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px;
  background: var(--bg-soft);
}
h2 {
  font-size: 13px;
  margin: 18px 0 8px;
  color: #344054;
}
h2:first-child {
  margin-top: 0;
}
.field {
  display: grid;
  gap: 4px;
  margin-bottom: 10px;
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
.log-head {
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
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
pre {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: pre-wrap;
  word-break: break-all;
}
.state {
  background: #eef2ff;
  color: #312e81;
  max-height: 240px;
  overflow: auto;
}
.log {
  background: #0f172a;
  color: #e2e8f0;
  min-height: 320px;
  max-height: calc(100vh - 220px);
  overflow: auto;
}
</style>
