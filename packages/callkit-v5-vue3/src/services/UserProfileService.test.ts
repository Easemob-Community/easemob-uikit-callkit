import { afterEach, describe, expect, it } from 'vitest'
import {
  clearProfileProviders,
  invalidateProfileRequests,
  registerGroupInfoProvider,
  registerUserInfoProvider,
  resolveGroupProfiles,
  resolveUserProfiles,
} from './UserProfileService'
import { useGlobalCallStore } from '../store/globalCall'

afterEach(() => {
  clearProfileProviders()
  useGlobalCallStore().reset()
})

describe('UserProfileService 请求代际', () => {
  it('账号切换后，旧账号在途用户资料结果被丢弃', async () => {
    let release: (list: any[]) => void = () => {}
    registerUserInfoProvider(
      () =>
        new Promise((resolve) => {
          release = resolve
        })
    )

    const pending = resolveUserProfiles(['u1'])
    // 模拟 updateClient：切换账号时作废在途请求
    invalidateProfileRequests()
    release([{ userId: 'u1', nickname: '旧账号昵称', avatarUrl: 'https://old.png' }])
    await pending

    expect(useGlobalCallStore().getUserInfo('u1').nickname).toBeFalsy()
    expect(useGlobalCallStore().getUserInfo('u1').avatarURL).toBeFalsy()
  })

  it('未作废时正常写入 provider 资料', async () => {
    registerUserInfoProvider(async () => [
      { userId: 'u2', nickname: '新账号昵称', avatarUrl: 'https://new.png' },
    ])

    await resolveUserProfiles(['u2'])

    expect(useGlobalCallStore().getUserInfo('u2')).toMatchObject({
      nickname: '新账号昵称',
      avatarURL: 'https://new.png',
    })
  })

  it('账号切换后，旧账号在途群资料结果被丢弃', async () => {
    let release: (list: any[]) => void = () => {}
    registerGroupInfoProvider(
      () =>
        new Promise((resolve) => {
          release = resolve
        })
    )

    const pending = resolveGroupProfiles(['g1'])
    invalidateProfileRequests()
    release([{ groupId: 'g1', groupName: '旧群名' }])
    const result = await pending

    expect(result.g1).toBeUndefined()
  })
})
