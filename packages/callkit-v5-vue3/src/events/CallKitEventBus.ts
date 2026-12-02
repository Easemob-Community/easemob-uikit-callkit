/**
 * 轻量事件总线
 *
 * 职责：把 core 事件投影成 Vue 层可订阅的业务事件。
 * 与 core 的 EventBus 区分开：这里只在 Vue 层使用，不参与信令。
 */

export type EventHandler = (payload: any) => void

export class CallKitEventBus {
  private handlers = new Map<string, Set<EventHandler>>()

  on(event: string, handler: EventHandler): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set())
    }
    this.handlers.get(event)!.add(handler)
    return () => this.off(event, handler)
  }

  off(event: string, handler: EventHandler): void {
    const set = this.handlers.get(event)
    if (!set) return
    set.delete(handler)
    if (set.size === 0) this.handlers.delete(event)
  }

  emit(event: string, payload?: any): void {
    const set = this.handlers.get(event)
    if (!set) return
    // 复制一份，允许 handler 内部退订
    for (const handler of Array.from(set)) {
      try {
        handler(payload)
      } catch (err) {
        console.error(`[CallKitEventBus] handler error: ${event}`, err)
      }
    }
  }

  clear(): void {
    this.handlers.clear()
  }
}

export const callKitEventBus = new CallKitEventBus()
