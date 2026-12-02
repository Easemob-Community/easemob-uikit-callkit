/**
 * 仅用于本仓库 `tsc --noEmit` 的全局声明。
 * HBuilderX 编译时由 uni-app x 注入完整类型。
 */
declare const uni: {
  navigateTo(options: { url: string; fail?: (error: unknown) => void }): void
  navigateBack(options?: Record<string, unknown>): void
  getSystemInfoSync(): {
    statusBarHeight?: number
    platform?: string
    safeAreaInsets?: { top?: number; bottom?: number }
  }
  getMenuButtonBoundingClientRect(): { top: number; bottom: number; left: number; right: number; width: number; height: number }
  [key: string]: any
}
