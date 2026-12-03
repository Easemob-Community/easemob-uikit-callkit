<template>
  <div class="group-member-list">
    <div class="member-list-header">
      <span>{{ title }}</span>
      <button class="member-list-close" type="button" @click="emit('close')">
        <CallKitIcon name="close" :width="16" :height="16" />
      </button>
    </div>

    <div class="member-list-body">
      <div v-if="loading" class="member-list-empty">加载中...</div>
      <div v-else-if="!candidates.length" class="member-list-empty">暂无可邀请成员</div>
      <label
        v-for="member in candidates"
        :key="member.userId"
        class="member-item"
        :class="{ 'is-disabled': disabledIds.has(member.userId) }"
      >
        <input
          type="checkbox"
          :value="member.userId"
          :disabled="disabledIds.has(member.userId)"
          :checked="selectedIds.includes(member.userId)"
          @change="toggle(member.userId)"
        />
        <span class="member-avatar">
          <img v-if="member.avatarUrl" :src="member.avatarUrl" :alt="member.nickname" />
          <span v-else>{{ (member.nickname || member.userId).slice(0, 1).toUpperCase() }}</span>
        </span>
        <span class="member-name">{{ member.nickname || member.userId }}</span>
      </label>
    </div>

    <div class="member-list-footer">
      <button class="member-cancel" type="button" @click="emit('close')">取消</button>
      <button class="member-confirm" type="button" :disabled="!selectedIds.length" @click="confirm">
        邀请{{ selectedIds.length ? `(${selectedIds.length})` : '' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useChatClientStore } from '../../../store/chatClient'
import { logger } from '../../../utils/logger'
import type { GroupMember } from '../types'
import CallKitIcon from './CallKitIcon.vue'

const props = withDefaults(
  defineProps<{
    groupId?: string
    members?: GroupMember[]
    existingUserIds?: string[]
    title?: string
  }>(),
  {
    groupId: '',
    members: () => [],
    existingUserIds: () => [],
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

const disabledIds = computed(() => new Set(props.existingUserIds))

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

<style scoped>
.group-member-list {
  width: 340px;
  max-width: 100%;
  max-height: 70vh;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  background: #1b1e2a;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}

.member-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  font-size: 15px;
  font-weight: 600;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.member-list-close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.member-list-body {
  flex: 1;
  min-height: 120px;
  overflow-y: auto;
  padding: 8px;
}

.member-list-empty {
  padding: 32px 0;
  text-align: center;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.5);
}

.member-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
}

.member-item:hover {
  background: rgba(255, 255, 255, 0.06);
}

.member-item.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.member-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  flex-shrink: 0;
}

.member-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.member-name {
  font-size: 13px;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.member-list-footer {
  display: flex;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.member-cancel,
.member-confirm {
  flex: 1;
  height: 36px;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 13px;
}

.member-cancel {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.member-confirm {
  background: #6d5efc;
  color: #fff;
}

.member-confirm:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
