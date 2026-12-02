<template>
  <div class="easemob-callkit-provider">
    <div
      v-if="initError"
      style="padding: 8px 12px; border: 1px solid #f5c2c7; border-radius: 6px; background: #fef2f2; color: #b42318; font-size: 12px;"
    >
      CallKit 初始化失败：{{ initError }}
    </div>
    <slot v-if="mounted"></slot>
  </div>
</template>

<script setup lang="ts">
import { watch, computed, onUnmounted, ref, onMounted } from 'vue'
import type { ProviderConfig, UserInfoProvider } from '../types'
import { useCallKitCore } from '../composables/useCallKitCore'
import { useChatClientStore } from '../store/chatClient'
import { logger, LogLevel } from '../utils/logger'
import {
  registerUserInfoProvider,
  registerGroupInfoProvider,
  clearProfileProviders,
} from '../services/UserProfileService'
import { createCallKitV5, type CallKitV5Instance } from '../platform/factory'
import { WebRtcService } from '../platform/rtc/WebRtcService'
import { getRingtoneService } from '../services/RingtoneService'
import { VERSION as CORE_VERSION } from '@easemob-community/callkit-core-v5'
import type { CallKitEvent } from '@easemob-community/callkit-core-v5'

const mounted = ref(false)
const initError = ref('')

const defaultInitConfig = {
  debug: false,
  enableRingtone: true,
  resizable: true,
  draggable: true,
  inviteTimeout: 30000,
}

const props = defineProps<ProviderConfig>()
const chatClientStore = useChatClientStore()
const callKitCore = useCallKitCore()

watch(
  () => props.chatClient,
  async (client) => {
    if (client) {
      logger.info('CallKit Provider 接收到环信客户端实例')
      chatClientStore.setClient(client)
    } else {
      logger.warn('CallKit Provider 未接收到环信客户端实例')
      chatClientStore.setClient(null)
      // 登出/切空：必须销毁 core 与 RTC，否则旧 IM 监听与频道连接会残留
      await teardownCallKit()
    }
  },
  { immediate: true }
)

// agoraAppId 运行期变更：重建通话前先让 RTC 服务用新 AppId
watch(
  () => props.agoraAppId,
  (appId) => {
    if (!appId) return
    rtcService?.setAppId(appId)
  }
)

// agoraClient 运行期变更：空闲时立即替换，通话中挂断后生效
watch(
  () => props.agoraClient,
  async (client) => {
    if (!client || !rtcService) return
    try {
      await rtcService.replaceClient(client as any)
    } catch (err) {
      logger.error('[EasemobChatCallKit] 替换 Agora Client 失败', err)
    }
  }
)

const effectiveInitConfig = computed(() => ({
  ...defaultInitConfig,
  ...props.initConfig,
}))

let instance: CallKitV5Instance | null = null
let rtcService: WebRtcService | null = null
let initializing = false
let unsubscribeRingtone: (() => void) | null = null
let ringtoneListenersBound = false

const RING_STOP_EVENTS = new Set([
  'callAccepted',
  'singleCallAccepted',
  'singleCallStarted',
  'singleCallConnected',
  'groupCallStarted',
  'groupCallAccepted',
  'groupCallConnected',
  'callEnded',
  'singleCallEnded',
  'singleCallCanceled',
  'singleCallRefused',
  'singleCallTimeout',
  'singleCallBusy',
  'groupCallEnded',
  'groupCallCanceled',
  'groupCallRefused',
  'groupCallTimeout',
  'groupCallBusy',
  'callCanceled',
  'callRefused',
  'callTimeout',
  'callBusy',
  'callError',
])

function handleRingtoneEvent(event: CallKitEvent): void {
  const ringtone = getRingtoneService()
  const payload = (event as any).payload || {}

  if (event.type === 'incomingCall') {
    ringtone.play('incoming')
    return
  }

  if (event.type === 'singleCallInvited') {
    if (payload.isCaller === true) ringtone.play('outgoing')
    return
  }

  if (event.type === 'groupCallInit') {
    const localUserId = (chatClientStore.getChatClient as any)?.user || ''
    if (!localUserId || payload.callerUserId === localUserId) ringtone.play('outgoing')
    return
  }

  if (RING_STOP_EVENTS.has(event.type)) ringtone.stop()
}

function stopRingtone(): void {
  getRingtoneService().stop()
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.hidden) stopRingtone()
}

function setupRingtone(): void {
  const ringtone = getRingtoneService()
  ringtone.setEnabled(effectiveInitConfig.value.enableRingtone !== false)

  if (!unsubscribeRingtone) {
    unsubscribeRingtone = callKitCore.onCallEvent(handleRingtoneEvent)
  }

  if (!ringtoneListenersBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pagehide', stopRingtone)
    ringtoneListenersBound = true
  }
}

function teardownRingtone(): void {
  unsubscribeRingtone?.()
  unsubscribeRingtone = null

  if (ringtoneListenersBound && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('pagehide', stopRingtone)
    ringtoneListenersBound = false
  }

  stopRingtone()
}

function applyLoggerConfig() {
  const config = effectiveInitConfig.value
  if (config.logLevel !== undefined) {
    logger.setLevel(config.logLevel)
  } else {
    logger.setDebug(!!config.debug)
  }
  logger.info('CallKit Provider 初始化配置', {
    debug: config.debug,
    logLevel: config.logLevel ?? 'auto',
    inviteTimeout: config.inviteTimeout,
  })
  logger.verbose(`CallKit 当前日志级别: ${logger.getCurrentLevelName()}`)
}

function createDefaultUserInfoProvider(client: any): UserInfoProvider {
  return async (userIds: string[]) => {
    const response = await client.fetchUserInfoById(userIds, ['nickname', 'avatarurl'])
    const data = response?.data || {}
    return Object.entries(data).map(([userId, info]: [string, any]) => ({
      userId,
      nickname: info?.nickname,
      avatarUrl: info?.avatarurl || info?.avatarUrl,
    }))
  }
}

async function teardownCallKit(): Promise<void> {
  teardownRingtone()
  callKitCore.detach()
  mounted.value = false

  const current = instance
  instance = null
  if (current) {
    try {
      await current.dispose()
    } catch (err) {
      logger.warn('[EasemobChatCallKit] 销毁 core 失败', err)
    }
  }

  const service = rtcService
  rtcService = null
  if (service) {
    try {
      await service.destroy()
    } catch (err) {
      logger.warn('[EasemobChatCallKit] 销毁 RTC 服务失败', err)
    }
  }

  clearProfileProviders()
}

async function initCallKit() {
  const client = chatClientStore.getChatClient
  if (!client || initializing || instance) return
  initializing = true
  try {
    if (!rtcService) {
      rtcService = new WebRtcService({
        appId: props.agoraAppId || '',
        client: props.agoraClient,
      })
      await rtcService.initialize()
    }

    instance = createCallKitV5({
      client,
      rtcService,
      userProfile: {
        userId: (client as any).user || '',
      },
      inviteTimeout: effectiveInitConfig.value.inviteTimeout,
      logger,
    })

    callKitCore.attach(instance, rtcService)
    setupRingtone()
    initError.value = ''
    // 只有 core 装配成功后才渲染业务 UI，避免 UI 在 attach 之前调用控制 API
    mounted.value = true
    logger.info('[EasemobChatCallKit] callkit-v5 已装配', { core: CORE_VERSION })
  } catch (err) {
    initError.value = err instanceof Error ? err.message : String(err)
    logger.error('[EasemobChatCallKit] 初始化失败', err)
  } finally {
    initializing = false
  }
}

watch(
  [() => props.getUserInfo, () => chatClientStore.getChatClient],
  () => {
    const client = chatClientStore.getChatClient
    if (props.getUserInfo) {
      registerUserInfoProvider(props.getUserInfo)
    } else if (client) {
      registerUserInfoProvider(createDefaultUserInfoProvider(client))
    }
    if (props.getGroupInfo) {
      registerGroupInfoProvider(props.getGroupInfo)
    }
  },
  { immediate: true }
)

watch(
  () => props.isMiniCore,
  (isMiniCore) => {
    chatClientStore.setIsMiniCore(!!isMiniCore)
  },
  { immediate: true }
)

watch(
  () => effectiveInitConfig.value.enableRingtone,
  (enabled) => {
    const ringtone = getRingtoneService()
    ringtone.setEnabled(enabled !== false)
    if (enabled === false) ringtone.stop()
  }
)

onMounted(async () => {
  applyLoggerConfig()
  await initCallKit()
})

watch(
  () => chatClientStore.getChatClient,
  async (client, oldClient) => {
    if (!client || client === oldClient) return
    if (!instance) {
      await initCallKit()
      return
    }
    try {
      instance.updateClient(client)
      logger.info('[EasemobChatCallKit] 账号切换，core IM client 已更新')
    } catch (err) {
      logger.error('[EasemobChatCallKit] 更新 core IM client 失败', err)
    }
  }
)

onUnmounted(async () => {
  await teardownCallKit()
  chatClientStore.setClient(null)
})
</script>
