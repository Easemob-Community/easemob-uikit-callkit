/**
 * 轻量级日志接口
 * 核心库不依赖外部日志库（如 dexie），通过接口允许上层注入自定义 logger。
 */

export interface Logger {
  error(message: string, ...args: any[]): void
  warn(message: string, ...args: any[]): void
  info(message: string, ...args: any[]): void
  debug(message: string, ...args: any[]): void
  verbose(message: string, ...args: any[]): void
  signal?(direction: 'send' | 'recv', action: string, meta?: Record<string, any>): void
  stateChange?(from: any, to: any, meta?: Record<string, any>): void
  rtc?(event: string, meta?: Record<string, any>): void
  event?(event: string, meta?: Record<string, any>): void
}

const defaultLogger: Logger = {
  error: (msg, ...args) => console.error(`[CallKitCore] ${msg}`, ...args),
  warn: (msg, ...args) => console.warn(`[CallKitCore] ${msg}`, ...args),
  info: (msg, ...args) => console.info(`[CallKitCore] ${msg}`, ...args),
  debug: (msg, ...args) => console.log(`[CallKitCore] ${msg}`, ...args),
  verbose: () => {}, // 默认关闭 verbose
}

let globalLogger: Logger = defaultLogger

export function setLogger(logger: Logger): void {
  globalLogger = logger
}

export function getLogger(): Logger {
  return globalLogger
}

// Only sanitize the logging copy. Events and RTC adapters must receive the original credentials.
function safeValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return value.replace(/((?:[\w-]*token|authorization|password)["']?\s*[:=]\s*["']?(?:Bearer\s+)?)[^\s"',}&]+/gi, '$1[REDACTED]')
  }
  if (!value || typeof value !== 'object') return value
  if (depth >= 6) return '[truncated]'
  if (value instanceof Error) return { name: value.name, message: safeValue(value.message) }
  if (Array.isArray(value)) return value.map(item => safeValue(item, depth + 1))
  const copy: Record<string, unknown> = Object.create(null)
  for (const key of Object.keys(value)) {
    if (/(token|password|authorization)$/i.test(key)) copy[key] = '[REDACTED]'
    else {
      const field = Object.getOwnPropertyDescriptor(value, key)
      if (field && 'value' in field) copy[key] = safeValue(field.value, depth + 1)
    }
  }
  return copy
}

export function redactLogger(logger: Logger): Logger {
  const output: Partial<Logger> = {}
  for (const key of ['debug', 'info', 'warn', 'error', 'verbose', 'signal', 'stateChange', 'rtc', 'event'] as const) {
    const write = logger[key]
    if (write) output[key] = (...args: any[]) => Reflect.apply(write, logger, args.map(arg => safeValue(arg)))
  }
  return output as Logger
}
