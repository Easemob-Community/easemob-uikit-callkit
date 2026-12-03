/**
 * useCallKitEvents — 业务事件订阅
 *
 * 事件总线是模块级单例；组件卸载时调用返回的退订函数即可。
 */
import { callKitEventBus } from '../events/CallKitEventBus'

export type CallKitEventHandler = (payload: any) => void

export function useCallKitEvents() {
  return {
    on(event: string, handler: CallKitEventHandler): () => void {
      return callKitEventBus.on(event, handler)
    },

    off(event: string, handler: CallKitEventHandler): void {
      callKitEventBus.off(event, handler)
    },

    onCallEnded(handler: CallKitEventHandler): () => void {
      return callKitEventBus.on('callEnded', handler)
    },
  }
}
