---
title: 宿主接入与 IM 连接复用（uni-app x）
description: 根据宿主是否已集成环信 IM（或 uniApp UIKit），选择 createCallKitHost 一站式托管或 createUniappAppCallKit 连接复用模式。
---

# 宿主接入与 IM 连接复用（uni-app x）

在接入 `em-callkit-app-x` 前，请先确认你的宿主工程是否已经初始化并登录了环信 `easemob-websdk` 的 `ChatClient`：

| 模式 | 适用场景 | 入口函数 | IM 连接生命周期归属 |
|---|---|---|---|
| **模式 A：一站式托管** | 纯音视频项目，或尚未在别处初始化环信 IM 连接的新工程 | `createCallKitHost()` | 由 CallKit Host 自动初始化、登录并在 `dispose()` 时登出 |
| **模式 B：复用已有连接** | 宿主已集成环信聊天业务（如已接入 [uniApp UIKit](/uniapp/) 或自研 IM 模块） | `createUniappAppCallKit()` + `attachCallStageHost()` | 由宿主业务自己管理登录与登出，CallKit 仅挂载信令监听 |

> [!CAUTION] 严禁双实例重复登录同一账号
> 如果宿主聊天模块已经登录了 `ChatClient`，**切勿再调用模式 A 的 `createCallKitHost` 创建第二个 `ChatClient` 登录同一账号**，否则会导致同端连接互踢或来电信令被分流丢失。

---

## 模式 A：`createCallKitHost` 一站式托管

一行调用即可串联「初始化 `ChatClient` → Token 登录 → 创建 `CallKitCore` → 挂载通话页事件中继 → 来电/外呼自动跳转 `/pages/call/call`」：

```ts
// common/callkit.ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost, type CallKitHost } from '@/uni_modules/em-callkit-app-x'

let host: CallKitHost | null = null

export async function initCallKit(params: {
  appKey: string
  userId: string
  token: string
  nickname?: string
}) {
  // 重复登录或切换账号前，先销毁旧实例
  if (host) {
    await host.dispose()
    host = null
  }

  host = await createCallKitHost({
    ...params,
    callPageUrl: '/pages/call/call',
    onImConnectionChange: (e) => {
      console.log('[IM 连接变化]', e.state, e.reason)
    },
    onEvent: (e) => {
      console.log('[通话事件]', e.type, e.payload)
    },
  })
  return host
}

export async function callSingleVideo(calleeUserId: string) {
  if (!host) throw new Error('CallKit 尚未初始化')
  await host.inviteCall({
    calleeUserId,
    callType: CALL_TYPE.VIDEO_1V1,
  })
}

export async function callGroupVideo(groupId: string, participantIds: string[]) {
  if (!host) throw new Error('CallKit 尚未初始化')
  // 预热被邀成员昵称头像缓存
  await host.primeUserProfiles(participantIds)
  await host.inviteGroupCall({
    groupId,
    participantIds,
    callType: CALL_TYPE.VIDEO_MULTI,
  })
}

export async function destroyCallKit() {
  const current = host
  host = null
  await current?.dispose()
}
```

> [!NOTE]
> `createCallKitHost` 内部已固定 `rtcOwnership: 'component'`，业务层不要再创建额外的 `RtcCallSession` 或 `AgoraAppRtcAdapter`。

---

## 模式 B：复用宿主已有 `ChatClient`（含与 `uniApp UIKit` 共存）

当宿主工程已自行维护 `ChatClient`（或通过 `uniApp UIKit` 的 `EmKit` 完成初始化与登录）时，请按以下两步将 CallKit 挂载到现有连接上：

### 1. 确保宿主 `ChatClient.init` 注册了必需 Managers

```ts
import { ChatClient } from 'easemob-websdk'
import { ChatManager } from 'easemob-websdk/managers/chat'
import { UserInfoManager } from 'easemob-websdk/managers/user-info'
import { GroupManager } from 'easemob-websdk/managers/group'

const client = ChatClient.init({
  appKey: 'your_org#your_app',
  managers: [ChatManager, UserInfoManager, GroupManager],
})
```

### 2. 封装连接复用服务层

在宿主登录成功后调用 `attachCallKitToClient`，在宿主登出前调用 `detachCallKit`：

```ts
// common/callkit-existing-im.ts
import { CALL_TYPE, type CallKitEvent } from '@easemob-community/callkit-core-v5'
import {
  attachCallStageHost,
  createUniappAppCallKit,
  type SDK5ChatClient,
  type UniappAppCallKit,
  type UserProfile,
} from '@/uni_modules/em-callkit-app-x'

export interface AttachExistingImOptions {
  /** 已完成 login 的 easemob-websdk 5.x ChatClient */
  client: SDK5ChatClient
  currentUser: {
    userId: string
    nickname?: string
    avatarURL?: string
  }
  callPageUrl?: string
  defaultRtcAppId?: string
  /** 可选：从宿主自有用户 Store 同步读取昵称头像 */
  getCustomProfile?: (userId: string) => { nickname?: string, avatarURL?: string } | undefined
  onEvent?: (event: CallKitEvent) => void
}

let callkit: UniappAppCallKit | null = null
let detachStage: (() => void) | null = null
let detachView: (() => void) | null = null
let onCallPage = false
const profileCache: Record<string, { nickname?: string, avatarURL?: string }> = {}

/** 从环信 UserInfoManager 批量预热用户昵称头像 */
export async function primeCallUserProfiles(userIds: string[]): Promise<void> {
  if (!callkit || !userIds.length) return
  try {
    const list: UserProfile[] = await callkit.imAdapter.fetchUserInfoById(userIds)
    list.forEach((item) => {
      profileCache[item.userId] = { nickname: item.nickname, avatarURL: item.avatarURL }
    })
  }
  catch (error) {
    console.warn('[CallKit] 预热用户资料失败', error)
  }
}

/** 在宿主 ChatClient 登录成功后调用一次 */
export async function attachCallKitToClient(options: AttachExistingImOptions): Promise<UniappAppCallKit> {
  await detachCallKit()

  const callPageUrl = options.callPageUrl || '/pages/call/call'
  profileCache[options.currentUser.userId] = {
    nickname: options.currentUser.nickname || options.currentUser.userId,
    avatarURL: options.currentUser.avatarURL,
  }

  const instance = createUniappAppCallKit({
    client: options.client,
    // 使用内置 em-call-stage 通话页时必须固定为 'component'
    rtcOwnership: 'component',
    defaultRtcAppId: options.defaultRtcAppId,
    userProfile: {
      userId: options.currentUser.userId,
      nickname: options.currentUser.nickname || options.currentUser.userId,
      avatarURL: options.currentUser.avatarURL,
    },
    resolveProfile: userId => options.getCustomProfile?.(userId) || profileCache[userId],
    onEvent: (event) => {
      const payload = event.payload as {
        callerUserId?: string
        callerInfo?: { nickname?: string, avatarURL?: string }
      }
      if (event.type === 'incomingCall' && payload.callerUserId && payload.callerInfo) {
        profileCache[payload.callerUserId] = payload.callerInfo
      }
      options.onEvent?.(event)
    },
  })

  const callUi = instance.callUi!
  onCallPage = false

  // 1. 挂载通话页 JSON 事件桥中继
  detachStage = attachCallStageHost({
    callUi,
    core: instance.core,
    onClosed: () => {
      onCallPage = false
    },
  })

  // 2. 来电或外呼进入可见态时自动打开通话页
  detachView = callUi.onChange((view) => {
    if (!view.visible || onCallPage) return
    onCallPage = true
    uni.navigateTo({
      url: callPageUrl,
      fail: () => {
        onCallPage = false
      },
    })
  })

  callkit = instance
  return instance
}

/** 一对一外呼 */
export async function inviteSingleCall(calleeUserId: string, callType: CALL_TYPE): Promise<void> {
  if (!callkit) throw new Error('[CallKit] 尚未挂载到 ChatClient')
  await primeCallUserProfiles([calleeUserId])
  await callkit.core.inviteCall({ calleeUserId, callType })
}

/** 群音视频外呼 */
export async function inviteGroupCall(params: {
  groupId: string
  participantIds: string[]
  callType: CALL_TYPE
}): Promise<void> {
  if (!callkit) throw new Error('[CallKit] 尚未挂载到 ChatClient')
  await primeCallUserProfiles(params.participantIds)
  await callkit.core.inviteGroupCall(params)
}

/** 宿主退出登录前调用（不会主动调用 client.logout，登出归宿主自己控制） */
export async function detachCallKit(): Promise<void> {
  detachView?.()
  detachStage?.()
  detachView = null
  detachStage = null
  onCallPage = false

  const current = callkit
  callkit = null
  if (current) {
    await current.dispose()
  }
}
```
