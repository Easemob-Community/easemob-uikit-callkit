/// <reference types="vite/client" />

/**
 * 构建期注入的全局常量（由 vite.config.ts / playground/vite.config.ts 的 define 提供）。
 *
 * 必须放在独立的 .d.ts 中：若与使用处写在同一模块，
 * esbuild 会把该标识符视为本地声明而不做 define 替换，导致 dev 模式显示 "dev"。
 */
declare const __CALLKIT_VUE3_VERSION__: string
