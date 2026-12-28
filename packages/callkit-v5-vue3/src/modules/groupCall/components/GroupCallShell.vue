<template>
  <div v-if="session" ref="elementRef" class="gcall-shell" :class="{ 'is-dragging': isDragging }" :style="style">
    <!-- Header（拖拽触发区） -->
    <div class="gcall-header" :inert="isCleared" :class="{ hidden: isCleared }" @mousedown="startDrag">
      <div class="gcall-header-left" :title="statusText + ' · ' + activeParticipants.length + '人'">
        <span class="gcall-title">{{ displayTitle }}</span>
        <span class="gcall-duration">{{ durationText }}</span>
      </div>
      <div class="gcall-header-right" @mousedown.stop>
        <button type="button" class="gcall-header-btn" title="添加成员" aria-label="邀请成员" @click="showMemberList = true">
          <CallKitIcon name="person-add-fill" :width="20" :height="20" />
        </button>
        <button type="button" class="gcall-header-btn" title="清屏" aria-label="清屏" @click="toggleCleared">
          <CallKitIcon name="chevron-4-all-around" :width="20" :height="20" />
        </button>
        <button type="button" class="gcall-header-btn" title="最小化" aria-label="最小化通话" @click="handleMinimize">
          <CallKitIcon name="chevron-4-cluster" :width="20" :height="20" />
        </button>
      </div>
    </div>

    <!-- 状态提示：媒体输入 / 网络 / 播放被拦截 / 错误 -->
    <div v-if="hasNotices" class="group-call-notices">
      <div v-if="mediaWarnings.length > 0" class="group-call-notice is-warning">
        <span>⚠️ {{ mediaWarnings.join('；') }}</span>
      </div>
      <div v-if="!networkOnline" class="group-call-notice is-network">
        <span>⚠️ 网络已断开，通话可能中断</span>
      </div>
      <div v-if="autoplayBlocked" class="group-call-notice is-info">
        <span>🔇 浏览器已阻止远端音频播放</span>
        <button type="button" @click="handleResumeAutoplay">恢复声音</button>
      </div>
      <div v-if="error" class="group-call-notice is-error">
        <span>{{ error.error || error.type }}</span>
        <button type="button" @click="clearError">关闭</button>
      </div>
    </div>

    <main class="gcall-content" @click.self="toggleCleared">
      <VideoGrid
        v-if="layoutMode === 'grid'"
        :participants="activeParticipants"
        :selected-id="selectedId"
        :get-video-track="getParticipantVideoTrack"
        @select="selectParticipant"
      />
      <MainVideoLayout
        v-else
        :participants="activeParticipants"
        :selected-id="selectedId"
        :get-video-track="getParticipantVideoTrack"
        @select="selectedId = $event"
        @exit="showGrid"
      />

      <button v-if="isCleared" class="gcall-restore" type="button" @click="toggleCleared">
        <span class="gcall-clear-hint show">点击画面恢复控制栏</span>
      </button>
    </main>

    <!-- Controls -->
    <div class="gcall-controls" :inert="isCleared" :class="{ hidden: isCleared }">
      <!-- 静音 -->
      <div class="gcall-control-group">
        <button
          class="gcall-control-btn"
          :class="{ active: !audioEnabled }"
          type="button"
          :aria-label="audioEnabled ? '静音' : '取消静音'"
          :aria-pressed="!audioEnabled"
          @click="toggleAudio"
        >
          <CallKitIcon
            :name="!audioEnabled ? 'mic-slash' : 'mic-on'"
            :width="20"
            :height="20"
          />
        </button>
        <span class="gcall-control-label">
          {{ !audioEnabled ? '取消静音' : '静音' }}
        </span>
      </div>

      <!-- 摄像头 -->
      <div v-if="isVideoCall" class="gcall-control-group">
        <button
          class="gcall-control-btn"
          :class="{ 'disabled-state': !videoEnabled }"
          type="button"
          :aria-label="videoEnabled ? '关闭摄像头' : '开启摄像头'"
          :aria-pressed="!videoEnabled"
          @click="toggleVideo"
        >
          <CallKitIcon
            :name="videoEnabled ? 'video-camera' : 'video-camera-xmark'"
            :width="20"
            :height="20"
          />
        </button>
        <span class="gcall-control-label">
          {{ videoEnabled ? '关闭摄像头' : '开启摄像头' }}
        </span>
      </div>

      <!-- 挂断 -->
      <div class="gcall-control-group">
        <button type="button" aria-label="挂断通话" class="gcall-control-btn hangup" @click="handleHangup">
          <CallKitIcon name="phone-hang" :width="20" :height="20" />
        </button>
        <span class="gcall-control-label">挂断</span>
      </div>
      <DeviceSelector class="gcall-devices" :show-camera="isVideoCall" :camera-enabled="isVideoCall && videoEnabled" />
    </div>

    <div v-if="showMemberList" class="easemob-chat-member-list-modal" @click.self="showMemberList = false">
      <EasemobChatGroupMemberList
        :group-id="session.groupId"
        :members="members"
        :existing-user-ids="activeUserIds"
        :inviting-user-ids="invitingUserIds"
        @close="showMemberList = false"
        @invite="handleInvite"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCallKitCore } from '../../../composables/useCallKitCore'
import { useCallKit } from '../../../composables/useCallKit'
import { useParticipants } from '../../../composables/useParticipants'
import { useDraggable } from '../../../composables/useDraggable'
import { useGlobalCallStore } from '../../../store/globalCall'
import type { GroupMember } from '../types'
import { logger } from '../../../utils/logger'
import CallKitIcon from './CallKitIcon.vue'
import DeviceSelector from '../../../components/DeviceSelector.vue'
import VideoGrid from './VideoGrid.vue'
import MainVideoLayout from './MainVideoLayout.vue'
import EasemobChatGroupMemberList from './EasemobChatGroupMemberList.vue'

const props = withDefaults(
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

const {
  callState,
  mediaInputStatus,
  autoplayBlocked,
  networkOnline,
  error,
  clearError,
  resumeAutoplay,
} = useCallKitCore()
const { hangup, inviteMoreParticipants, toggleAudio, toggleVideo } = useCallKit()
const {
  session,
  activeParticipants,
  durationText,
  getParticipantVideoTrack,
} = useParticipants()
const globalCallStore = useGlobalCallStore()

const layoutMode = ref<'grid' | 'main'>('grid')
const selectedId = ref('')
const showMemberList = ref(false)
const isCleared = ref(false)

const { elementRef, style, startDrag, isDragging } = useDraggable({
  centered: true,
  width: 800,
  height: 600,
  boundary: true,
  boundaryPadding: 10,
})

const displayTitle = computed(
  () =>
    props.groupName ||
    session.value?.groupName ||
    props.groupId ||
    session.value?.groupId ||
    '群组通话'
)

const isVideoCall = computed(() => session.value?.callType === 'video')
const audioEnabled = computed(() => callState.audioEnabled)
const videoEnabled = computed(() => callState.videoEnabled)

const statusText = computed(() => (isVideoCall.value ? '群组视频通话' : '群组语音通话'))

const activeUserIds = computed(() => activeParticipants.value.map((p) => p.userId))

const invitingUserIds = computed(() =>
  activeParticipants.value.filter((p) => p.state === 'invited').map((p) => p.userId)
)

const mediaWarnings = computed(() => {
  const warnings: string[] = []
  const status = mediaInputStatus.value
  if (status.hasMicrophone === false) warnings.push('未检测到麦克风设备')
  if (isVideoCall.value && status.hasCamera === false) warnings.push('未检测到摄像头设备')
  if (status.audioInputActive === false) warnings.push('麦克风无输入，请检查设备')
  if (isVideoCall.value && status.videoInputActive === false) {
    warnings.push('摄像头无画面输入，请检查设备')
  }
  return warnings
})

const hasNotices = computed(
  () =>
    mediaWarnings.value.length > 0 ||
    !networkOnline.value ||
    autoplayBlocked.value ||
    !!error.value
)

async function handleResumeAutoplay(): Promise<void> {
  try {
    await resumeAutoplay()
  } catch (err) {
    logger.warn('[GroupCallShell] 恢复远端音频失败', err)
  }
}

function toggleCleared(): void {
  isCleared.value = !isCleared.value
}

function selectParticipant(userId: string): void {
  if (activeParticipants.value.length < 2) return
  selectedId.value = userId
  layoutMode.value = 'main'
}

function showGrid(): void {
  selectedId.value = ''
  layoutMode.value = 'grid'
}

function handleMinimize(): void {
  globalCallStore.setMinimized(true)
}

async function handleInvite(userIds: string[]): Promise<void> {
  showMemberList.value = false
  if (!userIds.length) return
  try {
    await inviteMoreParticipants(userIds)
  } catch (err) {
    logger.error('[GroupCallShell] 邀请成员失败', err)
  }
}

async function handleHangup(): Promise<void> {
  try {
    await hangup()
  } catch (err) {
    logger.error('[GroupCallShell] 挂断失败', err)
  }
}
</script>

<style scoped src="./GroupCallShell.css"></style>
