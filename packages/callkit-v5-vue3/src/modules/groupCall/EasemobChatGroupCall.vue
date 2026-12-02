<template>
  <GroupCallShell
    v-if="visible"
    :group-id="groupId"
    :group-name="groupName"
    :members="members"
  />
  <!-- 最小化后必须保留恢复入口：复用通用小窗（群通话只显示时长与人数） -->
  <EasemobChatMiniWindow
    v-else-if="showMiniWindow"
    @expand="handleExpand"
    @close="handleHangup"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useGroupCallStore } from '../../store/groupCall'
import { useGlobalCallStore } from '../../store/globalCall'
import { useCallKit } from '../../composables/useCallKit'
import { logger } from '../../utils/logger'
import type { GroupMember } from './types'
import GroupCallShell from './components/GroupCallShell.vue'
import EasemobChatMiniWindow from '../../components/EasemobChatMiniWindow.vue'

withDefaults(
  defineProps<{
    groupId?: string
    groupName?: string
    members?: GroupMember[]
  }>(),
  {
    groupId: '',
    groupName: '',
    members: () => [],
  }
)

const groupCallStore = useGroupCallStore()
const globalCallStore = useGlobalCallStore()
const { hangup } = useCallKit()

const visible = computed(() => groupCallStore.isActive && !globalCallStore.isMinimized)
const showMiniWindow = computed(() => groupCallStore.isActive && globalCallStore.isMinimized)

function handleExpand(): void {
  globalCallStore.setMinimized(false)
}

async function handleHangup(): Promise<void> {
  try {
    await hangup()
  } catch (err) {
    logger.error('[EasemobChatGroupCall] 小窗挂断失败', err)
    // 挂断失败时先展开，让用户能在主界面重试
    globalCallStore.setMinimized(false)
  }
}
</script>
