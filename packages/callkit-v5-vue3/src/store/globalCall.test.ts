import { beforeEach, describe, expect, it } from 'vitest'
import { useGlobalCallStore } from './globalCall'

describe('globalCall store 资料优先级', () => {
  const store = useGlobalCallStore()

  beforeEach(() => {
    store.reset()
  })

  it('业务显式资料不会被信令或 Provider 覆盖', () => {
    store.setUserInfo('u1', { nickname: '业务昵称', avatarURL: 'explicit-avatar' })
    store.setUserInfo('u1', { nickname: '信令昵称', avatarURL: 'signal-avatar' }, 'signal')
    store.batchSetUserInfo({ u1: { nickname: 'provider', avatarURL: 'provider-avatar' } }, 'provider')

    expect(store.getUserInfo('u1')).toEqual({
      nickname: '业务昵称',
      avatarURL: 'explicit-avatar',
    })
  })

  it('信令资料覆盖 Provider，但保留显式字段', () => {
    store.setUserInfo('u1', { nickname: '业务昵称' }, 'explicit')
    store.batchSetUserInfo({ u1: { nickname: 'provider', avatarURL: 'provider-avatar' } })
    store.setUserInfo('u1', { avatarURL: 'signal-avatar' }, 'signal')

    expect(store.getUserInfo('u1')).toEqual({
      nickname: '业务昵称',
      avatarURL: 'signal-avatar',
    })
  })

  it('Provider 只补空字段', () => {
    store.setUserInfo('u1', { nickname: '已有昵称' }, 'signal')
    store.batchSetUserInfo({ u1: { nickname: 'provider', avatarURL: 'provider-avatar' } })

    expect(store.getUserInfo('u1')).toEqual({
      nickname: '已有昵称',
      avatarURL: 'provider-avatar',
    })
  })

  it('未缓存的用户直接返回空对象', () => {
    expect(store.getUserInfo('missing')).toEqual({})
  })

  it('群资料按同一套来源等级合并', () => {
    store.setGroupInfo('g1', { groupName: '业务群名' }, 'explicit')
    store.batchSetGroupInfo({ g1: { groupName: 'Provider 群名', groupAvatar: 'avatar' } })
    store.setGroupInfo('g1', { groupName: '信令群名' }, 'signal')

    expect(store.getGroupInfo('g1')).toEqual({
      groupName: '业务群名',
      groupAvatar: 'avatar',
    })
  })

  it('reset 清空用户与群资料缓存', () => {
    store.setUserInfo('u1', { nickname: '昵称' })
    store.setGroupInfo('g1', { groupName: '群名' })

    store.reset()

    expect(store.getUserInfo('u1')).toEqual({})
    expect(store.getGroupInfo('g1')).toEqual({})
  })
})
