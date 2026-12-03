/**
 * ChatClient 状态（模块级单例，替代 Pinia）
 *
 * 只保存 UI 需要的连接信息；IM 信令由 platform/im adapter 独立处理。
 */
import { shallowReactive } from 'vue'
import type { SDK5ChatClient } from '../platform/im/SDK5IMConnectionAdapter'
import { logger } from '../utils/logger'

interface ChatClientState {
  client: SDK5ChatClient | null
  isConnected: boolean
  isMiniCore: boolean
}

// 必须用 shallowReactive：SDK5 ChatClient 是类实例，内部有非配置只读属性（如 chatManager），
// 深度代理会触发 Proxy 不变量错误，也会破坏类实例的私有字段与 this 绑定。
const state = shallowReactive<ChatClientState>({
  client: null,
  isConnected: false,
  isMiniCore: false,
})

let boundClient: SDK5ChatClient | null = null
const boundHandlers: Array<{ event: string; handler: (...args: any[]) => void }> = []

function unbindStatusHandlers() {
  if (!boundClient) return
  for (const { event, handler } of boundHandlers) {
    try {
      ;(boundClient as any).removeEventHandler?.(event, handler)
    } catch (err) {
      logger.debug('[chatClientStore] 解绑事件失败', { event, err })
    }
  }
  boundHandlers.length = 0
  boundClient = null
}

function bindStatusHandlers(client: SDK5ChatClient) {
  const onConnected = () => {
    state.isConnected = true
  }
  const onDisconnected = () => {
    state.isConnected = false
  }

  const pairs: Array<[string, (...args: any[]) => void]> = [
    ['connected', onConnected],
    ['disconnected', onDisconnected],
  ]

  for (const [event, handler] of pairs) {
    try {
      ;(client as any).addEventHandler?.(event, handler)
      boundHandlers.push({ event, handler })
    } catch (err) {
      logger.debug('[chatClientStore] 绑定事件失败', { event, err })
    }
  }
  boundClient = client
}

export function useChatClientStore() {
  return {
    get getChatClient(): SDK5ChatClient | null {
      return state.client as SDK5ChatClient | null
    },
    get getIsConnected(): boolean {
      return state.isConnected
    },
    get getIsMiniCore(): boolean {
      return state.isMiniCore
    },
    get getClientDeviceId(): string {
      const client = state.client as any
      return client?.deviceId || client?.context?.deviceId || ''
    },

    setClient(client: SDK5ChatClient | null): void {
      if (state.client === client) return
      unbindStatusHandlers()
      state.client = client
      if (client) {
        // SDK5 没有统一的在线状态字段，先按"已登录即连接"处理，事件到达后再修正
        state.isConnected = true
        bindStatusHandlers(client)
        logger.info('[chatClientStore] ChatClient 已设置')
      } else {
        state.isConnected = false
        logger.info('[chatClientStore] ChatClient 已清空')
      }
    },

    setIsMiniCore(value: boolean): void {
      state.isMiniCore = value
    },

    destroy(): void {
      unbindStatusHandlers()
      state.client = null
      state.isConnected = false
    },
  }
}
