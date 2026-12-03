/**
 * 用户/群组资料服务
 *
 * 优先级：业务显式设置 > 信令携带 > Provider。
 * Provider 失败只记录日志，不阻塞通话。
 */
import { logger } from '../utils/logger'
import { useGlobalCallStore, type GroupInfo } from '../store/globalCall'
import type { GroupInfoProvider, UserInfoProvider } from '../types'

let userInfoProvider: UserInfoProvider | null = null
let groupInfoProvider: GroupInfoProvider | null = null

/**
 * 资料请求代际。
 *
 * 账号切换 / Provider 重建时递增，作废在途请求——旧账号返回的资料不得回写到新账号的缓存。
 */
let requestEpoch = 0

/** 作废所有在途资料请求（账号切换、Provider 重置时调用） */
export function invalidateProfileRequests(): void {
  requestEpoch++
}

export function registerUserInfoProvider(provider: UserInfoProvider | null): void {
  userInfoProvider = provider
}

export function registerGroupInfoProvider(provider: GroupInfoProvider | null): void {
  groupInfoProvider = provider
}

export function clearProfileProviders(): void {
  invalidateProfileRequests()
  userInfoProvider = null
  groupInfoProvider = null
}

/** 批量补全用户资料（已缓存的跳过） */
export async function resolveUserProfiles(userIds: string[]): Promise<void> {
  const globalCallStore = useGlobalCallStore()
  const missing = Array.from(new Set(userIds.filter(Boolean))).filter((id) => {
    const info = globalCallStore.getUserInfo(id)
    return !info.nickname || !info.avatarURL
  })

  if (!missing.length || !userInfoProvider) return

  const epoch = requestEpoch
  try {
    const list = await userInfoProvider(missing)
    if (epoch !== requestEpoch) {
      logger.debug('[UserProfileService] 用户资料请求已过期，丢弃结果', { count: list?.length || 0 })
      return
    }
    const map: Record<string, { nickname?: string; avatarURL?: string }> = {}
    for (const item of list || []) {
      if (!item?.userId) continue
      map[item.userId] = {
        ...(item.nickname ? { nickname: item.nickname } : {}),
        ...(item.avatarUrl ? { avatarURL: item.avatarUrl } : {}),
      }
    }
    globalCallStore.batchSetUserInfo(map, 'provider')
  } catch (err) {
    logger.warn('[UserProfileService] 获取用户资料失败', err)
  }
}

/** 批量补全群组资料（写入缓存并按字段等级合并） */
export async function resolveGroupProfiles(groupIds: string[]): Promise<Record<string, GroupInfo>> {
  const result: Record<string, GroupInfo> = {}
  const globalCallStore = useGlobalCallStore()

  const missing = Array.from(new Set(groupIds.filter(Boolean))).filter((id) => {
    const info = globalCallStore.getGroupInfo(id)
    return !info.groupName && !info.groupAvatar
  })

  if (!missing.length || !groupInfoProvider) return result

  const epoch = requestEpoch
  try {
    const list = await groupInfoProvider(missing)
    if (epoch !== requestEpoch) {
      logger.debug('[UserProfileService] 群组资料请求已过期，丢弃结果', { count: list?.length || 0 })
      return result
    }
    for (const item of list || []) {
      if (!item?.groupId) continue
      const info: GroupInfo = {
        ...(item.groupName ? { groupName: item.groupName } : {}),
        ...(item.groupAvatar ? { groupAvatar: item.groupAvatar } : {}),
      }
      if (!info.groupName && !info.groupAvatar) continue
      result[item.groupId] = info
    }
    globalCallStore.batchSetGroupInfo(result, 'provider')
  } catch (err) {
    logger.warn('[UserProfileService] 获取群组资料失败', err)
  }
  return result
}
