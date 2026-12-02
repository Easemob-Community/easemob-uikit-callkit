<template>
  <div class="call-stream-container" :class="{ 'is-audio': props.type === 'audio' }">
    <!-- 远程视频 - 全屏背景 -->
    <div class="remote-video-container">
      <!-- 只有视频通话才显示远程视频容器（Agora play 需要 div 容器，不能是 video 元素） -->
      <div v-if="props.type === 'video'" ref="remoteVideo" class="remote-video"></div>
      
      <!-- 占位符：视频通话等待视频流 或 语音通话显示对方信息 -->
      <div v-if="props.type === 'audio' || !hasRemoteVideo" class="remote-placeholder">
        <template v-if="props.type === 'video' && isRemoteVideoOff">
          <!-- 对方摄像头已关闭 -->
          <div class="avatar-placeholder camera-off">
            <svg class="camera-off-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M3 3L21 21M16 16V19C16 19.5523 15.5523 20 15 20H5C4.44772 20 4 19.5523 4 19V9C4 8.44772 4.44772 8 5 8H8M21 15V9L17 13M17 13V7C17 6.44772 16.5523 6 16 6H10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <p class="remote-name">{{ remoteUserName || '对方' }}</p>
          <p class="call-status-text">摄像头已关闭</p>
        </template>
        <template v-else>
          <div class="avatar-placeholder">
            <svg class="user-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
              <path fill-rule="evenodd" clip-rule="evenodd" d="M8 8.90816C8 9.63672 8.16477 10.3145 8.4943 10.9414C8.83953 11.5683 9.30245 12.0681 9.88305 12.4409C10.4637 12.8136 11.0992 13 11.7896 13C12.4801 13 13.1156 12.8136 13.6962 12.4409C14.2768 12.0681 14.7319 11.5683 15.0615 10.9414C15.4067 10.3145 15.5793 9.63672 15.5793 8.90816V7.09184C15.5793 6.34633 15.4067 5.66012 15.0615 5.03321C14.7319 4.40631 14.2768 3.91495 13.6962 3.55913C13.1156 3.18638 12.4801 3 11.7896 3C11.0992 3 10.4637 3.18638 9.88305 3.55913C9.30245 3.91495 8.83953 4.40631 8.4943 5.03321C8.16477 5.66012 8 6.34633 8 7.09184V8.90816ZM12 14C13.4313 14 14.7194 14.1986 15.8644 14.5957C16.8286 14.9267 17.6648 15.3901 18.3729 15.9858C18.9605 16.4657 19.4124 16.987 19.7288 17.5496C19.9096 17.8972 20 18.3522 20 18.9149C20 19.4775 19.8117 19.9657 19.435 20.3794C19.0734 20.7931 18.629 21 18.1017 21H5.89831C5.371 21 4.91902 20.7931 4.54237 20.3794C4.18079 19.9657 4 19.4775 4 18.9149C4 18.3522 4.0904 17.8972 4.27119 17.5496C4.58757 16.987 5.03955 16.4657 5.62712 15.9858C6.33522 15.3901 7.17137 14.9267 8.13559 14.5957C9.2806 14.1986 10.5687 14 12 14Z" />
            </svg>
          </div>
          <p class="remote-name">{{ remoteUserName || '对方' }}</p>
          <!-- 只有视频通话才显示"连接中"，语音通话显示通话时长 -->
          <p v-if="props.type === 'video'" class="connecting-text">连接中...</p>
          <p v-else class="call-status-text">语音通话中</p>
        </template>
      </div>
    </div>

    <!-- 本地视频 - 悬浮小窗 -->
    <div v-if="props.type === 'video'" class="local-video-container">
      <video ref="localVideo" class="local-video" autoplay muted></video>
      <div v-if="!isVideoEnabled" class="local-video-disabled">
        <svg class="camera-off-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M3 3L21 21M16 16V19C16 19.5523 15.5523 20 15 20H5C4.44772 20 4 19.5523 4 19V9C4 8.44772 4.44772 8 5 8H8M21 15V9L17 13M17 13V7C17 6.44772 16.5523 6 16 6H10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
    </div>

    <!-- 通话信息栏 -->
    <CallInfoBar :duration="callDuration" />

    <!-- 状态提示：媒体输入异常 / 网络 / 播放被拦截 / 错误 -->
    <div v-if="hasNotices" class="call-notices">
      <div v-if="mediaWarnings.length > 0" class="media-input-warning">
        <p v-for="warning in mediaWarnings" :key="warning">⚠️ {{ warning }}</p>
      </div>
      <div v-if="!networkOnline" class="call-notice call-notice-network">
        <p>⚠️ 网络已断开，通话可能中断</p>
      </div>
      <div v-if="autoplayBlocked" class="call-notice call-notice-autoplay">
        <p>🔇 浏览器已阻止远端音频播放</p>
        <button type="button" @click="handleResumeAutoplay">恢复声音</button>
      </div>
      <div v-if="error" class="call-notice call-notice-error">
        <p>{{ error.error || error.type }}</p>
        <button type="button" @click="clearError">关闭</button>
      </div>
    </div>

    <!-- 控制按钮 -->
    <CallControls 
      :is-muted="isMuted"
      :is-video-enabled="isVideoEnabled"
      :show-video="props.type === 'video'"
      @toggle-mute="toggleMute"
      @toggle-video="toggleVideo"
      @end-call="endCall"
    />

    <!-- 音视频设备切换（摄像头/麦克风） -->
    <DeviceSelector
      class="call-device-selector"
      :show-camera="props.type === 'video'"
      :camera-enabled="props.type === 'video' && isVideoEnabled"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import type { IAgoraRTCRemoteUser } from 'agora-rtc-sdk-ng'
import { useRtcService } from '../../composables/useRtcService'
import { useSingleCallStore } from '../../store/singleCall'
import { useGlobalCallStore } from '../../store/globalCall'
import { useCallKit } from '../../composables/useCallKit'
import { useCallKitCore } from '../../composables/useCallKitCore'
import { CALL_STATUS } from '@easemob-community/callkit-core-v5'
import { logger } from '../../utils/logger'
import CallInfoBar from './CallInfoBar.vue'
import CallControls from './CallControls.vue'
import DeviceSelector from '../DeviceSelector.vue'

interface CallStreamProps {
  type: 'audio' | 'video'
}

const props = defineProps<CallStreamProps>()

const emit = defineEmits<{
  ended: []
}>()

// 从 core 获取单聊域状态和 RTC 服务实例
const {
  callState: coreCallState,
  peerUserId,
  localStream: coreLocalStream,
  mediaInputStatus,
  autoplayBlocked,
  networkOnline,
  error,
  clearError,
  resumeAutoplay,
  toggleAudio: coreToggleAudio,
  toggleVideo: coreToggleVideo,
} = useCallKitCore()
const rtc = useRtcService()
const singleCallStore = useSingleCallStore()
const globalCallStore = useGlobalCallStore()
const rtcService = computed(() => rtc.getRtcService())

const localVideo = ref<HTMLVideoElement>()
const remoteVideo = ref<HTMLVideoElement>()

// 单聊域 RTC 媒体状态（阶段 4：从 useCallKitRtc 全局状态迁移到 useCallKitCore）
const isMuted = computed(() => !coreCallState.audioEnabled)
const isVideoEnabled = computed(() => coreCallState.videoEnabled)
const isInCall = computed(() => coreCallState.status === CALL_STATUS.IN_CALL)

// 通话时长（从 store 获取格式化后的字符串）
const callDuration = computed(() => singleCallStore.formattedCallDuration)

// 远程用户信息
const remoteUserName = computed(() => {
  if (peerUserId.value) {
    const userInfo = globalCallStore.getUserInfo(peerUserId.value)
    return userInfo.nickname || peerUserId.value
  }
  return ''
})

// 是否有远程视频
const hasRemoteVideo = ref(false)
// 对方是否发布了远程视频轨道（用于区分"未连接"和"摄像头已关闭"）
const remoteVideoEnabled = ref(false)
// 当前正在播放的远程视频轨道，避免重复 play 和便于停止
let currentRemoteVideoTrack: any = null
// 远程视频播放锁，防止 user-published 事件和重试逻辑并发执行导致画面错乱
let isPlayingRemoteVideo = false
// 重试计数
const retryCount = ref(0)
const MAX_RETRY = 5

// 对方摄像头是否处于关闭状态：通话已接通且对方没有发布视频
const isRemoteVideoOff = computed(() => {
  return props.type === 'video' &&
    isInCall.value &&
    !remoteVideoEnabled.value &&
    !hasRemoteVideo.value
})

// 切换静音
// 统一走 core 状态机（单一事实源）：core 翻转状态 → LOCAL_AUDIO_CHANGED →
// RtcAdapter.setAudioEnabled → RtcService；失败时 core 自动回滚状态机
const toggleMute = () => {
  try {
    coreToggleAudio()
    logger.info('切换静音：已通过 core 状态机发起')
  } catch (error) {
    logger.error('切换静音失败:', error)
  }
}

// 切换视频
// 统一走 core 状态机（单一事实源），理由同 toggleMute。
// 此前直接调用 rtcService.toggleVideo 会绕过 core 状态机，
// 导致 core 的 videoEnabled 永远停在初始值并被每秒 syncState 刷回，形成"开了空转"死锁
const toggleVideo = () => {
  try {
    coreToggleVideo()
    logger.info('切换视频：已通过 core 状态机发起')
  } catch (error) {
    logger.error('切换视频失败:', error)
  }
}

// 媒体输入异常提示（设备缺失 / 设备无实际输入）
const mediaWarnings = computed(() => {
  const warnings: string[] = []
  const status = mediaInputStatus.value
  if (status.hasMicrophone === false) {
    warnings.push('未检测到麦克风设备')
  }
  if (props.type === 'video' && status.hasCamera === false) {
    warnings.push('未检测到摄像头设备')
  }
  if (status.audioInputActive === false) {
    warnings.push('麦克风无输入，请检查设备')
  }
  if (props.type === 'video' && status.videoInputActive === false) {
    warnings.push('摄像头无画面输入，请检查设备')
  }
  return warnings
})

const hasNotices = computed(() => {
  return (
    mediaWarnings.value.length > 0 ||
    !networkOnline.value ||
    autoplayBlocked.value ||
    !!error.value
  )
})

/** 用户手势后恢复远端音频（浏览器自动播放策略） */
const handleResumeAutoplay = async () => {
  try {
    await resumeAutoplay()
  } catch (err) {
    logger.warn('恢复远端音频失败', err)
  }
}

/** 为所有远程用户挂载音频播放（Agora 视频轨不承载音频，需单独播放音频轨） */
const playRemoteAudioTracks = async () => {
  const service = rtcService.value
  if (!service) return
  const users = service.getRemoteUsers()
  for (const user of users) {
    if (!user.audioTrack) continue
    await service.playRemoteAudio(user.uid)
  }
}

// 结束通话
const endCall = async () => {
  try {
    logger.info('用户点击挂断按钮，开始挂断流程')
    
    // 调用 CallService 发送挂断信令并清理资源
    const { hangup } = useCallKit()
    await hangup()
    
    logger.info('挂断流程完成')
  } catch (error) {
    logger.error('挂断失败:', error)
  } finally {
    // 发送 ended 事件通知父组件
    emit('ended')
  }
}

// 判断 Agora 错误是否表示远程用户已取消发布（不需要重试）
const isRemoteUserNotPublishedError = (error: any): boolean => {
  const message = error?.message || error?.code || String(error)
  return message.includes('REMOTE_USER_IS_NOT_PUBLISHED') ||
    message.includes('not published')
}

// 设置远程视频播放
// 支持传入 Agora UID（字符串数字），未传入时使用第一个远程用户
const playRemoteVideo = async (targetUid?: string) => {
  if (!rtcService.value || !remoteVideo.value) {
    logger.warn('播放远程视频失败：rtcService或remoteVideo元素不存在')
    return
  }

  // 加锁：防止 user-published 事件和重试逻辑并发执行
  if (isPlayingRemoteVideo) {
    logger.debug('远程视频播放已在进行中，跳过本次调用', { targetUid })
    return
  }
  isPlayingRemoteVideo = true

  try {
    // 获取RTC客户端
    const client = rtcService.value.getClient()
    if (!client || !client.remoteUsers || client.remoteUsers.length === 0) {
      logger.warn('播放远程视频失败：远程用户列表为空', { targetUid })
      return
    }

    // 根据 uid 匹配远程用户，未传入则使用第一个
    const remoteUser = targetUid
      ? client.remoteUsers.find((u) => u.uid.toString() === targetUid)
      : client.remoteUsers[0]

    if (!remoteUser) {
      logger.warn('播放远程视频失败：未找到远程用户', { targetUid })
      return
    }

    const remoteVideoTrack = remoteUser.videoTrack
      || rtcService.value.getRemoteVideoTrack(remoteUser.uid)

    if (remoteVideoTrack && remoteVideo.value) {
      try {
        // 先停止之前播放的轨道，并清空容器，避免 Agora 重复创建 video 元素导致画面叠加
        if (currentRemoteVideoTrack) {
          currentRemoteVideoTrack.stop()
          currentRemoteVideoTrack = null
        }
        remoteVideo.value.innerHTML = ''

        remoteVideoTrack.play(remoteVideo.value)
        currentRemoteVideoTrack = remoteVideoTrack
        hasRemoteVideo.value = true
        remoteVideoEnabled.value = true
        retryCount.value = 0 // 重置重试计数
        logger.info('远程视频开始播放', { uid: remoteUser.uid })
      } catch (error) {
        logger.error('播放远程视频失败', error)
      }
    } else {
      // 有限次数重试（等待 RtcService 自动订阅完成）
      if (retryCount.value < MAX_RETRY) {
        retryCount.value++
        logger.debug(`远程视频轨道未就绪，重试 ${retryCount.value}/${MAX_RETRY}`, { uid: remoteUser.uid })
        setTimeout(() => {
          playRemoteVideo(targetUid)
        }, 500)
      } else {
        logger.error(`播放远程视频失败：重试${MAX_RETRY}次后仍未找到远程视频轨道`, { uid: remoteUser.uid })
      }
    }
  } finally {
    isPlayingRemoteVideo = false
  }
}

// 播放本地视频
const playLocalVideo = () => {
  if (!rtcService.value || !localVideo.value) {
    return
  }
  
  // 如果不是视频通话,不需要播放本地视频
  if (props.type !== 'video') {
    return
  }
  
  // 获取本地视频轨道
  const client = rtcService.value.getClient()
  if (!client) {
    return
  }
  
  // 从 RtcService 获取本地视频流
  const localStream = rtcService.value.getLocalVideoStream()
  if (localStream) {
    const videoTrack = localStream.getVideoTracks()[0]
    if (videoTrack && videoTrack.readyState === 'live') {
      localVideo.value.srcObject = localStream
      // 显式调用 play()，避免某些浏览器在 srcObject 变更后不会自动播放
      localVideo.value.play().catch((err) => {
        logger.debug('本地视频 play() 被阻止或中断:', err)
      })
      logger.info('本地视频开始播放')
    }
  }
}

// RTC 事件处理器引用（用于组件卸载时解绑）
let userPublishedHandler: ((user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => void) | null = null
let userUnpublishedHandler: ((user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => void) | null = null
let userInfoUpdatedHandler: ((uid: string | number, message: string) => void) | null = null

// 生命周期清理引用（从 onMounted 提升到模块级，供 onUnmounted 使用）
let stopWatch: (() => void) | null = null
let stopLocalStreamWatch: (() => void) | null = null
let handleWindowExpanded: (() => void) | null = null
let handleVisibilityChange: (() => void) | null = null

onMounted(() => {
  // 不在这里加入频道，因为 callkit-core 已经处理了加入频道的逻辑
  // 这里只需要设置本地视频播放和监听远程用户事件
  logger.info('EasemobChatCallStream mounted, 等待RTC连接就绪')

  // 如果RTC已经连接，立即播放本地视频和远程视频
  if (isInCall.value) {
    playLocalVideo()
    if (props.type === 'video') {
      setTimeout(() => {
        retryCount.value = 0
        playRemoteVideo()
      }, 300)
    }
    void playRemoteAudioTracks()
  }

  // 监听RTC连接状态变化
  stopWatch = watch(
    () => isInCall.value,
    (connected) => {
      if (connected) {
        if (!localVideo.value?.srcObject) {
          playLocalVideo()
        }
        if (props.type === 'video' && !hasRemoteVideo.value) {
          retryCount.value = 0
          playRemoteVideo()
        }
        void playRemoteAudioTracks()
      }
    }
  )
  
  // 监听 localStream 的变化，当视频轨道重新创建时自动更新播放
  stopLocalStreamWatch = watch(
    () => coreLocalStream.value,
    (newStream) => {
      if (newStream && localVideo.value && props.type === 'video') {
        const videoTrack = newStream.getVideoTracks()[0]
        if (videoTrack && videoTrack.readyState === 'live') {
          // 检查是否是新的流，避免重复设置
          const currentStream = localVideo.value.srcObject as MediaStream | null
          if (!currentStream || currentStream.id !== newStream.id) {
            localVideo.value.srcObject = newStream
            // 显式调用 play()，确保摄像头重新开启后画面能立即渲染
            localVideo.value.play().catch((err) => {
              logger.debug('本地视频流更新后 play() 被阻止或中断:', err)
            })
            logger.info('本地视频流更新，重新播放', { streamId: newStream.id })
          }
        }
      } else if (!newStream && localVideo.value) {
        // 视频流被清空，清除播放
        localVideo.value.srcObject = null
        logger.info('本地视频流已清空')
      }
    },
    { immediate: false } // 不立即执行，等待组件挂载后
  )
  
  // 监听RTC事件 - 监听远程用户发布媒体
  if (rtcService.value) {
    const client = rtcService.value.getClient()
    if (client) {
      // RtcService 已经自动订阅了远程用户，这里只需要播放视频
      userPublishedHandler = async (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
        logger.info('组件收到远程用户发布媒体:', { uid: user.uid, mediaType })

        // 如果是视频，等待订阅完成后播放远程视频
        if (mediaType === 'video') {
          remoteVideoEnabled.value = true
          // 延迟一小段时间确保订阅完成
          setTimeout(() => {
            playRemoteVideo(user.uid.toString())
          }, 100)
        } else {
          void rtcService.value?.playRemoteAudio(user.uid)
        }
      }
      
      // 监听远程用户取消发布
      userUnpublishedHandler = (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => {
        if (mediaType === 'video') {
          hasRemoteVideo.value = false
          remoteVideoEnabled.value = false
          retryCount.value = 0
          if (currentRemoteVideoTrack) {
            try {
              currentRemoteVideoTrack.stop()
            } catch (e) {
              logger.warn('停止远程视频轨道失败', e)
            }
            currentRemoteVideoTrack = null
          }
        } else {
          rtcService.value?.stopRemoteAudio(user.uid)
        }
      }

      client.on('user-published', userPublishedHandler)
      client.on('user-unpublished', userUnpublishedHandler)
      // 远端仅关闭摄像头时只发 mute-video，不触发 unpublish，画面会卡在最后一帧
      userInfoUpdatedHandler = (uid, message) => {
        if (message === 'mute-video') {
          logger.info('远端关闭摄像头，停止播放并显示占位', { uid })
          hasRemoteVideo.value = false
          remoteVideoEnabled.value = false
          retryCount.value = 0
          if (currentRemoteVideoTrack) {
            try {
              currentRemoteVideoTrack.stop()
            } catch (e) {
              logger.warn('停止远程视频轨道失败', e)
            }
            currentRemoteVideoTrack = null
          }
          if (remoteVideo.value) remoteVideo.value.innerHTML = ''
        } else if (message === 'unmute-video') {
          logger.info('远端重新打开摄像头，恢复播放', { uid })
          remoteVideoEnabled.value = true
          setTimeout(() => {
            playRemoteVideo(String(uid))
          }, 100)
        }
      }
      client.on('user-info-updated', userInfoUpdatedHandler)
    }
  }
  
  // 监听窗口展开事件，重新播放远程视频
  handleWindowExpanded = () => {
    logger.info('收到窗口展开事件，重新播放远程视频')
    // 重置重试计数
    retryCount.value = 0
    // 延迟确保DOM已更新
    setTimeout(() => {
      if (props.type === 'video' && rtcService.value) {
        playRemoteVideo()
      }
    }, 200)
  }
  
  window.addEventListener('callkit:window-expanded', handleWindowExpanded)

  // 页面回到前台时尝试恢复被浏览器挂起的远端音频
  handleVisibilityChange = () => {
    if (document.hidden) return
    void handleResumeAutoplay()
    void playRemoteAudioTracks()
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

// onUnmounted 时不主动离开频道，由 CallService 统一管理
// 这样避免重复离开频道的操作
onUnmounted(() => {
  // 清理 store 订阅
  if (stopWatch) {
    stopWatch()
    stopWatch = null
  }
  if (stopLocalStreamWatch) {
    stopLocalStreamWatch()
    stopLocalStreamWatch = null
  }
  // 移除窗口事件监听
  if (handleWindowExpanded) {
    window.removeEventListener('callkit:window-expanded', handleWindowExpanded)
    handleWindowExpanded = null
  }
  if (handleVisibilityChange) {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    handleVisibilityChange = null
  }

  // 解绑 RTC 事件
  if (rtcService.value && userPublishedHandler && userUnpublishedHandler) {
    const client = rtcService.value.getClient()
    if (client) {
      client.off('user-published', userPublishedHandler)
      client.off('user-unpublished', userUnpublishedHandler)
      if (userInfoUpdatedHandler) client.off('user-info-updated', userInfoUpdatedHandler)
    }
  }
  userPublishedHandler = null
  userUnpublishedHandler = null
  userInfoUpdatedHandler = null

  // 停止当前播放的远程视频轨道，释放 Agora 内部播放器
  if (currentRemoteVideoTrack) {
    currentRemoteVideoTrack.stop()
    currentRemoteVideoTrack = null
  }

  // 不调用 stopCallTimer，由 CallService 统一管理
})
</script>

<style scoped src="./styles/EasemobChatCallStream.css"></style>