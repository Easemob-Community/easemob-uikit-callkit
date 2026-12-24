/**
 * CallKit Vue3 V5 日志器
 *
 * 控制台与可选的 IndexedDB 日志共用等级过滤。
 * 生产环境默认 INFO，debug 配置开启后为 DEBUG。
 */
import { recordLog } from './logStorage'
import type { Logger as CoreLogger } from '@easemob-community/callkit-core-v5'

export enum LogLevel {
  VERBOSE = 0,
  DEBUG = 1,
  INFO = 2,
  WARN = 3,
  ERROR = 4,
  NONE = 5,
}

const LEVEL_NAMES: Record<LogLevel, string> = {
  [LogLevel.VERBOSE]: 'VERBOSE',
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
  [LogLevel.NONE]: 'NONE',
}

const PREFIX = '[EasemobCallKit]'

/** core 需要的 Logger 契约（error/warn/info/debug/verbose + 可选诊断方法） */
export class CallKitLogger implements CoreLogger {
  private level: LogLevel = LogLevel.INFO

  setLevel(level: LogLevel): void {
    this.level = level
  }

  setDebug(enabled: boolean): void {
    this.level = enabled ? LogLevel.DEBUG : LogLevel.INFO
  }

  getLevel(): LogLevel {
    return this.level
  }

  getCurrentLevelName(): string {
    return LEVEL_NAMES[this.level] || 'UNKNOWN'
  }

  error(message: string, ...args: any[]): void {
    if (this.level > LogLevel.ERROR) return
    console.error(`${PREFIX} ${message}`, ...args)
    recordLog('ERROR', message, args)
  }

  warn(message: string, ...args: any[]): void {
    if (this.level > LogLevel.WARN) return
    console.warn(`${PREFIX} ${message}`, ...args)
    recordLog('WARN', message, args)
  }

  info(message: string, ...args: any[]): void {
    if (this.level > LogLevel.INFO) return
    console.info(`${PREFIX} ${message}`, ...args)
    recordLog('INFO', message, args)
  }

  debug(message: string, ...args: any[]): void {
    if (this.level > LogLevel.DEBUG) return
    console.log(`${PREFIX} ${message}`, ...args)
    recordLog('DEBUG', message, args)
  }

  verbose(message: string, ...args: any[]): void {
    if (this.level > LogLevel.VERBOSE) return
    console.log(`${PREFIX} ${message}`, ...args)
    recordLog('VERBOSE', message, args)
  }

  signal(direction: 'send' | 'recv', action: string, meta?: Record<string, any>): void {
    this.debug(`[signal:${direction}] ${action}`, meta)
  }

  stateChange(from: any, to: any, meta?: Record<string, any>): void {
    this.debug(`[state] ${String(from)} → ${String(to)}`, meta)
  }

  rtc(event: string, meta?: Record<string, any>): void {
    this.debug(`[rtc] ${event}`, meta)
  }

  event(event: string, meta?: Record<string, any>): void {
    this.debug(`[event] ${event}`, meta)
  }
}

export const logger = new CallKitLogger()

export type Logger = CallKitLogger
