<template>
  <div class="member-list-container" role="dialog" :aria-label="title">
    <div class="member-list-header">
      <h3>{{ title }}</h3>
      <button type="button" class="close-btn" aria-label="关闭" @click="emit('close')">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
    <div class="member-list-content">
      <div v-if="loading" class="loading-state">
        <div class="spinner" />
        <span>加载中...</span>
      </div>
      <div v-else-if="candidates.length === 0" class="empty-state">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <span>暂无可选成员</span>
      </div>
      <div v-else class="list">
        <div
          v-for="member in candidates"
          :key="member.userId"
          class="member-item"
          :class="{
            selected: selectedIds.includes(member.userId),
            disabled: disabledIds.has(member.userId) && !invitingUserIds.includes(member.userId),
            inviting: invitingUserIds.includes(member.userId)
          }"
          role="checkbox"
          :tabindex="disabledIds.has(member.userId) ? -1 : 0"
          :aria-disabled="disabledIds.has(member.userId)"
          :aria-checked="selectedIds.includes(member.userId)"
          @keydown.space.prevent="toggle(member.userId)"
          @click="toggle(member.userId)"
        >
          <div class="member-avatar-wrap">
            <img v-if="member.avatarUrl" :src="member.avatarUrl" class="member-avatar" />
            <div v-else class="member-avatar-fallback" :style="{ background: getAvatarGradient(member.userId) }">
              {{ (member.nickname || member.userId).slice(0, 1).toUpperCase() }}
            </div>
          </div>
          <span class="name">{{ member.nickname || member.userId }}</span>
          <div class="status">
            <span v-if="disabledIds.has(member.userId) && !invitingUserIds.includes(member.userId)" class="status-text">已在通话中</span>
            <span v-else-if="invitingUserIds.includes(member.userId)" class="status-text inviting">
              <span class="mini-spinner" />
              邀请中
            </span>
            <div v-else class="custom-checkbox" :class="{ checked: selectedIds.includes(member.userId) }">
              <svg v-if="selectedIds.includes(member.userId)" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="member-list-footer">
      <button type="button" class="cancel-btn" @click="emit('close')">取消</button>
      <button
        type="button" class="invite-btn"
        :disabled="selectedIds.length === 0"
        @click="confirm"
      >
        确定{{ selectedIds.length > 0 ? ` (${selectedIds.length})` : '' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useChatClientStore } from '../../../store/chatClient'
import { logger } from '../../../utils/logger'
import type { GroupMember } from '../types'
import { getAvatarGradient } from './avatarGradient'

const props = withDefaults(
  defineProps<{
    groupId?: string
    members?: GroupMember[]
    existingUserIds?: string[]
    invitingUserIds?: string[]
    title?: string
  }>(),
  {
    groupId: '',
    members: () => [],
    existingUserIds: () => [],
    invitingUserIds: () => [],
    title: '邀请成员',
  }
)

const emit = defineEmits<{
  close: []
  invite: [userIds: string[]]
}>()

const chatClientStore = useChatClientStore()

const fetchedMembers = ref<GroupMember[]>([])
const loading = ref(false)
const selectedIds = ref<string[]>([])

const sourceMembers = computed(() => (props.members.length ? props.members : fetchedMembers.value))

const disabledIds = computed(() => new Set([...props.existingUserIds, ...props.invitingUserIds]))

watch(disabledIds, (ids) => {
  selectedIds.value = selectedIds.value.filter((id) => !ids.has(id))
})

const candidates = computed(() =>
  sourceMembers.value.filter((member) => member.userId && member.userId !== '')
)

watch(
  () => props.members,
  () => {
    selectedIds.value = []
  }
)

function toggle(userId: string): void {
  if (disabledIds.value.has(userId)) return
  const index = selectedIds.value.indexOf(userId)
  if (index >= 0) selectedIds.value.splice(index, 1)
  else selectedIds.value.push(userId)
}

function confirm(): void {
  if (!selectedIds.value.length) return
  emit('invite', [...selectedIds.value])
  selectedIds.value = []
}

function normalizeMember(raw: any): GroupMember | null {
  if (!raw) return null
  const userId = raw.userId || raw.member || raw.name || ''
  if (!userId) return null
  return {
    userId: String(userId),
    ...(raw.nickname || raw.name ? { nickname: String(raw.nickname || raw.name) } : {}),
    ...(raw.avatarUrl || raw.avatar
      ? { avatarUrl: String(raw.avatarUrl || raw.avatar) }
      : {}),
  }
}

async function fetchMembers(): Promise<void> {
  if (props.members.length || !props.groupId) return
  const client = chatClientStore.getChatClient as any
  const getGroupMembers = client?.getGroupMembers
  if (typeof getGroupMembers !== 'function') {
    logger.warn('[GroupMemberList] 当前 SDK5 client 不支持 getGroupMembers，请通过 members 传入')
    return
  }
  loading.value = true
  try {
    const result = await getGroupMembers.call(client, { groupId: props.groupId, pageSize: 200 })
    const rawList = result?.data?.members || result?.members || result?.data || []
    fetchedMembers.value = (Array.isArray(rawList) ? rawList : [])
      .map(normalizeMember)
      .filter((m): m is GroupMember => !!m)
  } catch (err) {
    logger.warn('[GroupMemberList] 拉取群成员失败，请通过 members 传入', err)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void fetchMembers()
})
</script>

<style scoped src="./EasemobChatGroupMemberList.css"></style>
