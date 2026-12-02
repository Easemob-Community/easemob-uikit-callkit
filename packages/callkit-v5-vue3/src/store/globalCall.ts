/**
 * 跨领域共享状态（模块级单例）
 *
 * - userInfoMap：单聊/群聊共用的用户资料缓存（昵称/头像）
 * - groupInfoMap：群资料缓存（群名/群头像）
 * - isMinimized：通话窗口最小化状态
 *
 * 资料优先级按“字段”记录来源等级：业务显式设置(3) > 信令携带(2) > Provider 拉取(1)。
 * 只有等级不低于现有来源时才覆盖，从而保证显式资料不会被 invite/answer 冲掉，
 * 同时允许 Provider 补全空字段。
 */
import { reactive } from 'vue'
import type { UserInfo } from '../types'

const MAX_USER_CACHE = 500

export type ProfileSource = 'explicit' | 'signal' | 'provider'

export interface GroupInfo {
  groupName?: string
  groupAvatar?: string
}

type UserField = 'nickname' | 'avatarURL'
type GroupField = 'groupName' | 'groupAvatar'

const SOURCE_RANK: Record<ProfileSource, number> = {
  provider: 1,
  signal: 2,
  explicit: 3,
}

interface GlobalCallState {
  userInfoMap: Map<string, UserInfo>
  userFieldSource: Map<string, Partial<Record<UserField, ProfileSource>>>
  groupInfoMap: Map<string, GroupInfo>
  groupFieldSource: Map<string, Partial<Record<GroupField, ProfileSource>>>
  isMinimized: boolean
}

const state = reactive<GlobalCallState>({
  userInfoMap: new Map(),
  userFieldSource: new Map(),
  groupInfoMap: new Map(),
  groupFieldSource: new Map(),
  isMinimized: false,
})

function trimCache() {
  if (state.userInfoMap.size <= MAX_USER_CACHE) return
  const overflow = state.userInfoMap.size - MAX_USER_CACHE
  const keys = Array.from(state.userInfoMap.keys()).slice(0, overflow)
  for (const key of keys) {
    state.userInfoMap.delete(key)
    state.userFieldSource.delete(key)
  }
}

function canApply<F extends string>(
  sources: Partial<Record<F, ProfileSource>> | undefined,
  field: F,
  source: ProfileSource
): boolean {
  const current = sources?.[field]
  return !current || SOURCE_RANK[source] >= SOURCE_RANK[current]
}

export function useGlobalCallStore() {
  return {
    get isMinimized(): boolean {
      return state.isMinimized
    },
    set isMinimized(value: boolean) {
      state.isMinimized = value
    },

    getUserInfo(userId: string): UserInfo {
      // 纯读取：不能在读取时重排 Map，否则在 computed 内调用会修改自身依赖，
      // 触发重复求值/递归更新告警。淘汰顺序由 setUserInfo 的写入顺序维护。
      return state.userInfoMap.get(userId) || {}
    },

    setUserInfo(userId: string, info: UserInfo, source: ProfileSource = 'explicit'): void {
      if (!userId || !info) return
      const prev = state.userInfoMap.get(userId) || {}
      const sources = { ...(state.userFieldSource.get(userId) || {}) }
      const next: UserInfo = { ...prev }

      for (const field of ['nickname', 'avatarURL'] as const) {
        const value = info[field]
        if (!value) continue
        if (!canApply(sources, field, source)) continue
        next[field] = value
        sources[field] = source
      }

      state.userInfoMap.delete(userId)
      state.userInfoMap.set(userId, next)
      state.userFieldSource.set(userId, sources)
      trimCache()
    },

    batchSetUserInfo(map: Record<string, UserInfo>, source: ProfileSource = 'provider'): void {
      for (const [userId, info] of Object.entries(map)) {
        this.setUserInfo(userId, info, source)
      }
    },

    getGroupInfo(groupId: string): GroupInfo {
      return state.groupInfoMap.get(groupId) || {}
    },

    setGroupInfo(groupId: string, info: GroupInfo, source: ProfileSource = 'explicit'): void {
      if (!groupId || !info) return
      const prev = state.groupInfoMap.get(groupId) || {}
      const sources = { ...(state.groupFieldSource.get(groupId) || {}) }
      const next: GroupInfo = { ...prev }

      for (const field of ['groupName', 'groupAvatar'] as const) {
        const value = info[field]
        if (!value) continue
        if (!canApply(sources, field, source)) continue
        next[field] = value
        sources[field] = source
      }

      state.groupInfoMap.set(groupId, next)
      state.groupFieldSource.set(groupId, sources)
    },

    batchSetGroupInfo(map: Record<string, GroupInfo>, source: ProfileSource = 'provider'): void {
      for (const [groupId, info] of Object.entries(map)) {
        this.setGroupInfo(groupId, info, source)
      }
    },

    setMinimized(value: boolean): void {
      state.isMinimized = value
    },

    reset(): void {
      state.userInfoMap.clear()
      state.userFieldSource.clear()
      state.groupInfoMap.clear()
      state.groupFieldSource.clear()
      state.isMinimized = false
    },
  }
}
