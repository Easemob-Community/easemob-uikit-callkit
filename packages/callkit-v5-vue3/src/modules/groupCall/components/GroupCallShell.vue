<template>
  <div
    v-if="session"
    ref="elementRef"
    class="group-call-shell"
    :class="{ 'is-cleared': isCleared }"
    :style="style"
  >
    <header class="group-call-header" @mousedown="startDrag">
      <div class="group-call-title-wrap">
        <div class="group-call-title">{{ displayTitle }}</div>
        <div class="group-call-sub">
          {{ statusText }} · {{ durationText }} · {{ activeParticipants.length }}人
        </div>
      </div>
      <div class="group-call-header-actions" @mousedown.stop>
        <button
          class="header-icon-btn"
          type="button"
          :title="isCleared ? '恢复界面' : '清屏'"
          :aria-label="isCleared ? '恢复界面' : '清屏'"
          @click="toggleCleared"
        >
          <CallKitIcon name="chevron-4-cluster" :width="16" :height="16" />
        </button>
        <button
          class="header-icon-btn"
          type="button"
          title="最小化"
          aria-label="最小化通话"
          @click="handleMinimize"
        >
          <CallKitIcon name="chevron-4-all-around" :width="16" :height="16" />
        </button>
      </div>
    </header>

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

    <main class="group-call-body" @click="restoreIfCleared">
      <VideoGrid
        v-if="layoutMode === 'grid'"
        :participants="activeParticipants"
        :selected-id="selectedId"
        :get-video-track="getParticipantVideoTrack"
        @select="selectedId = $event"
      />
      <MainVideoLayout
        v-else
        :participants="activeParticipants"
        :selected-id="selectedId"
        :get-video-track="getParticipantVideoTrack"
        @select="selectedId = $event"
      />

      <div v-if="showMemberList" class="group-member-modal" @click.self="showMemberList = false">
        <EasemobChatGroupMemberList
          :group-id="session.groupId"
          :members="members"
          :existing-user-ids="activeUserIds"
          @close="showMemberList = false"
          @invite="handleInvite"
        />
      </div>
    </main>

    <footer class="group-call-footer" @mousedown.stop>
      <button
        class="control-btn"
        :class="{ 'is-off': !audioEnabled }"
        type="button"
        :title="audioEnabled ? '静音' : '取消静音'"
        :aria-label="audioEnabled ? '静音' : '取消静音'"
        :aria-pressed="!audioEnabled"
        @click="toggleAudio"
      >
        <CallKitIcon :name="audioEnabled ? 'mic-on' : 'mic-slash'" />
      </button>

      <button
        v-if="isVideoCall"
        class="control-btn"
        :class="{ 'is-off': !videoEnabled }"
        type="button"
        :title="videoEnabled ? '关闭摄像头' : '开启摄像头'"
        :aria-label="videoEnabled ? '关闭摄像头' : '开启摄像头'"
        :aria-pressed="!videoEnabled"
        @click="toggleVideo"
      >
        <CallKitIcon :name="videoEnabled ? 'video-camera' : 'video-camera-xmark'" />
      </button>

      <button class="control-btn" type="button" title="邀请成员" aria-label="邀请成员" @click="showMemberList = true">
        <CallKitIcon name="person-add-fill" />
      </button>

      <button
        class="control-btn"
        type="button"
        :title="layoutMode === 'grid' ? '切换主画面' : '切换网格'"
        :aria-label="layoutMode === 'grid' ? '切换为主画面布局' : '切换为网格布局'"
        @click="layoutMode = layoutMode === 'grid' ? 'main' : 'grid'"
      >
        <CallKitIcon :name="layoutMode === 'grid' ? 'chevron-4-cluster' : 'chevron-4-all-around'" />
      </button>

      <!-- 音视频设备切换（摄像头/麦克风） -->
      <DeviceSelector :show-camera="isVideoCall" :camera-enabled="isVideoCall && videoEnabled" />

      <button class="control-btn is-danger" type="button" title="挂断" aria-label="挂断通话" @click="handleHangup">
        <CallKitIcon name="phone-hang" />
      </button>
    </footer>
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

const { elementRef, style, startDrag } = useDraggable({
  centered: true,
  width: 960,
  height: 640,
  boundary: true,
  boundaryPadding: 16,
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

function restoreIfCleared(): void {
  if (isCleared.value) isCleared.value = false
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
