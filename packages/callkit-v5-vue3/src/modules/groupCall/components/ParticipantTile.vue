<template>
  <div
    class="group-participant-tile"
    :class="{
      'is-speaking': participant.isSpeaking && !participant.isMuted,
      'is-selected': selected,
    }"
    @click="emit('click', $event)"
  >
    <div
      v-show="showVideo"
      ref="videoContainer"
      class="participant-video"
      :class="{ 'is-local': participant.isLocal }"
    />

    <div v-if="!showVideo" class="participant-placeholder">
      <div class="participant-avatar">
        <img v-if="participant.avatarUrl" :src="participant.avatarUrl" :alt="participant.nickname" />
        <span v-else>{{ initial }}</span>
      </div>
      <div v-if="hintText" class="participant-hint">{{ hintText }}</div>
    </div>

    <span v-if="participant.isLocal" class="participant-local-tag">我</span>

    <div class="participant-footer">
      <span class="participant-name">{{ participant.nickname || participant.userId }}</span>
      <span v-if="participant.isMuted" class="participant-badge is-muted" title="已静音">
        <CallKitIcon name="mic-slash" :width="12" :height="12" />
      </span>
      <span
        v-else-if="participant.isSpeaking"
        class="participant-badge is-speaking"
        title="正在说话"
      >
        <CallKitIcon name="speaker-wave-2" :width="12" :height="12" />
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { GroupParticipantView } from '../../../store/groupCall'
import type { GroupVideoTrack } from '../../../composables/useParticipants'
import { logger } from '../../../utils/logger'
import CallKitIcon from './CallKitIcon.vue'

const props = withDefaults(
  defineProps<{
    participant: GroupParticipantView
    videoTrack?: GroupVideoTrack | null
    selected?: boolean
  }>(),
  {
    videoTrack: null,
    selected: false,
  }
)

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()

const videoContainer = ref<HTMLElement | null>(null)

const initial = computed(() => {
  const name = props.participant.nickname || props.participant.userId || '?'
  return name.slice(0, 1).toUpperCase()
})

const showVideo = computed(
  () => props.participant.isCameraOn && !!props.videoTrack && props.participant.state !== 'left'
)

const hintText = computed(() => {
  switch (props.participant.state) {
    case 'invited':
      return '邀请中...'
    case 'accepted':
      return '已接受，等待加入...'
    case 'left':
      return '已离开'
    case 'joinedRtc':
      return props.participant.isCameraOn ? '等待画面...' : '摄像头已关闭'
    default:
      return ''
  }
})

function stopPlayback(track: GroupVideoTrack | null | undefined = props.videoTrack): void {
  if (!track) return
  // 本地轨由 RTC 服务持有，stop() 可能终止摄像头采集。
  // 容器显隐、布局切换导致的组件重挂载都不能停本地轨，否则重新挂载后本地预览黑屏。
  if (props.participant.isLocal) return
  try {
    track.stop()
  } catch (err) {
    logger.debug('[ParticipantTile] 停止视频播放失败', err)
  }
}

async function playVideo(retry = 0): Promise<void> {
  if (!showVideo.value || !props.videoTrack) return
  // 等 v-show 把容器切到可见后再 play，避免向 display:none 的容器播放导致黑屏
  await nextTick()
  const container = videoContainer.value
  if (!container) return
  if (!container.clientWidth || !container.clientHeight) {
    // 布局尚未完成（如刚切网格/主画面），下一帧再试
    if (retry < 3 && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => void playVideo(retry + 1))
    }
    return
  }
  try {
    await props.videoTrack.play(container)
  } catch (err) {
    logger.warn('[ParticipantTile] 播放视频失败', err)
  }
}

watch(
  () => [props.videoTrack, props.participant.isCameraOn, props.participant.state] as const,
  (current, previous) => {
    const previousTrack = previous?.[0] as GroupVideoTrack | null | undefined
    const trackChanged = !!previousTrack && previousTrack !== current[0]
    // 本地成员常常先有 isCameraOn=true、后才有轨道（轨道由 RTC 服务在入会后创建），
    // 仅靠 isCameraOn 变化不会触发播放，必须把“轨道从无到有”也算作需要播放
    const trackAppeared = !previousTrack && !!current[0]
    // 仅在轨道真的被替换时停止旧轨，否则同一轨道会被反复 stop
    if (trackChanged) stopPlayback(previousTrack)

    if (!showVideo.value) {
      // 摄像头关闭：只停止远端轨渲染。本地轨 stop() 可能终止摄像头采集，不能在这里停
      if (!props.participant.isLocal) stopPlayback()
      return
    }

    // 摄像头重新打开、轨道首次出现或轨道替换后才需要重新播放
    if (trackChanged || trackAppeared || !previous?.[1] || previous?.[2] === 'left') {
      void playVideo()
    }
  },
  // DOM 更新后再播放：v-show 的可见性在 pre-flush 阶段还没生效
  { flush: 'post' }
)

onMounted(() => {
  void playVideo()
})

onBeforeUnmount(() => {
  stopPlayback()
})
</script>

<style scoped src="./ParticipantTile.css"></style>
