# 单聊 + 群聊 + 资料服务 + 话单事件完整接入模板

本模板展示生产环境中同时支持 **1v1 单聊、多人群聊（含被叫入会动态加载群成员列表）、自定义用户/群组资料查询、以及通话结束生成聊天话单** 的标准写法。

## 1. `src/App.vue`（Provider 装配与群成员上下文同步）

```vue
<template>
  <EasemobChatCallKitProvider
    v-if="chatClient"
    :chat-client="chatClient"
    :init-config="{ inviteTimeout: 30000, enableRingtone: true, debug: false }"
    :get-user-info="fetchUsersFromBackend"
    :get-group-info="fetchGroupsFromBackend"
  >
    <!-- 业务工作台（内部发起单聊/群聊、监听话单事件） -->
    <ChatWorkspace
      :current-user="currentUser"
      @active-group-change="handleGroupChange"
    />

    <!-- 自动显隐的通话 UI 组件群 -->
    <EasemobChatSingleCall />
    <EasemobChatGroupCall
      :group-id="activeGroup.groupId"
      :group-name="activeGroup.groupName"
      :members="activeGroup.members"
    />
    <InvitationNotification />
  </EasemobChatCallKitProvider>
</template>

<script setup lang="ts">
import { reactive, shallowRef } from 'vue'
import {
  EasemobChatCallKitProvider,
  EasemobChatSingleCall,
  EasemobChatGroupCall,
  InvitationNotification,
  type GroupInfoProvider,
  type GroupMember,
  type SDK5ChatClient,
  type UserInfoProvider,
} from '@easemob-community/callkit-vue3-v5'
import ChatWorkspace from './components/ChatWorkspace.vue'

// 假定由登录模块初始化（务必注册 ChatManager 并使用 shallowRef）
const chatClient = shallowRef<SDK5ChatClient | null>(null)
const currentUser = reactive({
  userId: 'alice',
  nickname: 'Alice',
  avatarURL: 'https://example.com/avatars/alice.png',
})

const activeGroup = reactive<{
  groupId: string
  groupName: string
  members: GroupMember[]
}>({
  groupId: '',
  groupName: '',
  members: [],
})

function handleGroupChange(payload: {
  groupId: string
  groupName: string
  members: GroupMember[]
}) {
  activeGroup.groupId = payload.groupId
  activeGroup.groupName = payload.groupName
  activeGroup.members = payload.members
}

// 对接业务后端的用户批量查询（注意返回字段为 avatarUrl）
const fetchUsersFromBackend: UserInfoProvider = async (userIds) => {
  const resp = await fetch('/api/users/batch-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userIds }),
  })
  const rows: Array<{ userId: string; nickname: string; avatar: string }> = await resp.json()
  return rows.map((r) => ({
    userId: r.userId,
    nickname: r.nickname,
    avatarUrl: r.avatar,
  }))
}

// 对接业务后端的群组批量查询
const fetchGroupsFromBackend: GroupInfoProvider = async (groupIds) => {
  const resp = await fetch('/api/groups/batch-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ groupIds }),
  })
  const rows: Array<{ groupId: string; name: string; avatar: string }> = await resp.json()
  return rows.map((g) => ({
    groupId: g.groupId,
    groupName: g.name,
    groupAvatar: g.avatar,
  }))
}
</script>
```

## 2. `src/components/ChatWorkspace.vue`（呼叫控制、被叫群成员同步与话单记录）

```vue
<template>
  <div class="workspace">
    <section>
      <h3>1v1 会话：bob</h3>
      <button @click="callPeer('bob', 'video')">发起视频通话</button>
      <button @click="callPeer('bob', 'audio')">发起语音通话</button>
    </section>

    <section>
      <h3>群会话：产品研发群（group-1001）</h3>
      <button @click="startGroupMeeting">发起群视频通话</button>
    </section>

    <section>
      <h3>本地通话记录</h3>
      <ul>
        <li v-for="(item, idx) in callRecords" :key="idx">{{ item }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  useCallKit,
  useCallKitEvents,
  type GroupMember,
} from '@easemob-community/callkit-vue3-v5'

const props = defineProps<{
  currentUser: { userId: string; nickname: string; avatarURL: string }
}>()

const emit = defineEmits<{
  activeGroupChange: [payload: { groupId: string; groupName: string; members: GroupMember[] }]
}>()

const kit = useCallKit()
const events = useCallKitEvents()
const callRecords = ref<string[]>([])

// 示例：从业务接口拉取指定群成员列表，供群通话「邀请成员」面板使用
async function syncGroupMembersForCall(groupId: string, groupName = '') {
  const resp = await fetch(`/api/groups/${encodeURIComponent(groupId)}/members`)
  const members: GroupMember[] = await resp.json()
  emit('activeGroupChange', { groupId, groupName, members })
  return members
}

onMounted(() => {
  // 注入当前登录用户资料（注意此处字段名为大写 avatarURL）
  kit.setUserInfo(props.currentUser.userId, {
    nickname: props.currentUser.nickname,
    avatarURL: props.currentUser.avatarURL,
  })
})

// 1. 监听通话结束，写入业务聊天窗口话单
const offCallEnded = events.onCallEnded((payload) => {
  const reason = payload?.reason || 'normal'
  const seconds = payload?.duration ? Math.floor(payload.duration / 1000) : 0
  callRecords.value.unshift(
    `通话结束 [callId=${payload?.callId || '-'}] 原因=${reason} 时长=${seconds}s`
  )
})

// 2. 作为被叫接听群聊时，自动加载该群成员列表以便在通话中继续邀请其他人
const offGroupAccepted = events.on('groupCallAccepted', (payload) => {
  if (payload?.groupId) {
    void syncGroupMembersForCall(payload.groupId, payload.groupName)
  }
})

onUnmounted(() => {
  offCallEnded()
  offGroupAccepted()
})

async function callPeer(targetUser: string, type: 'audio' | 'video') {
  await kit.call({ targetUser, type })
}

async function startGroupMeeting() {
  const groupId = 'group-1001'
  const groupName = '产品研发群'
  const members = await syncGroupMembersForCall(groupId, groupName)
  const invitees = members
    .map((m) => m.userId)
    .filter((id) => id && id !== props.currentUser.userId)

  await kit.groupCall({
    groupId,
    groupName,
    participantIds: invitees,
    callType: 'video',
  })
}
</script>
```
