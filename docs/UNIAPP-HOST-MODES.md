---
title: 宿主接入与 IM 连接复用（uni-app）
description: 在传统 uni-app App 中使用 createCallKitHost 一站式接入、复用已有 ChatClient 连接以及选择 RTC 所有权模式。
---

# 宿主接入与 IM 连接复用（uni-app）

根据宿主项目是否已经在聊天模块初始化了环信 `easemob-websdk` 的 `ChatClient`，`em-callkit-app` 提供两种接入入口：

- **模式 A（推荐新项目）**：调用 `createCallKitHost()`，由插件一站式托管 `ChatClient` 初始化、Token 登录、断线监听、通话页事件中继与自动路由跳转。
- **模式 B（已有聊天连接）**：调用 `createUniappAppCallKit()` + `attachCallStageHost()`，直接复用宿主已登录的 `ChatClient`（严禁再用 `createCallKitHost` 创建第二个连接抢同一账号）。

---

## 模式 A：`createCallKitHost` 一站式托管

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app'

const host = await createCallKitHost({
  appKey: 'your_org#your_app',
  userId: 'user001',
  token: 'YOUR_USER_TOKEN',
  nickname: '当前用户',
  callPageUrl: '/pages/call/call',
  onEvent: event => console.log('[CallKit]', event.type),
})

// 单聊外呼
await host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1,
})

// 群聊外呼：可先拉取群内除自己外的成员列表供用户勾选
const memberIds = await host.fetchGroupMemberIds('group_001')
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: memberIds.slice(0, 3),
  callType: CALL_TYPE.VIDEO_MULTI,
})

// 登出销毁
await host.dispose()
```

### `createCallKitHost` 配置项

| 选项 | 必填 | 说明 |
|---|---|---|
| `appKey` / `userId` / `token` | 是 | 环信 AppKey、用户 ID 与登录 Token |
| `nickname` | 否 | 当前用户在通话页展示的昵称 |
| `defaultRtcAppId` | 否 | 声网 App ID 兜底值；默认自动通过环信 SDK `getRTCTokenInfo()` 获取 |
| `callPageUrl` | 否 | 通话页路径，默认 `'/pages/call/call'` |
| `onNavigate` | 否 | 自定义导航函数（不走默认 `uni.navigateTo` 时传入） |
| `onImConnectionChange` | 否 | IM 连接断连与恢复回调 |
| `onEvent` | 否 | 通话事件回调，用于埋点与话单生成 |

`host` 实例同时暴露：`core`、`callUi`、`imAdapter`、`fetchGroupMemberIds()`、`primeUserProfiles()`、`markCallPageClosed()` 与 `dispose()`。

---

## 模式 B：复用已有 `ChatClient` 连接

当宿主聊天业务已经初始化并登录了 `ChatClient` 时，请确认宿主在 `ChatClient.init` 时已注册 `ChatManager`、`UserInfoManager` 与 `GroupManager`，然后在登录成功后挂载 CallKit：

```ts
// common/callkit-existing.ts（纯 JS 工程去掉类型标注即可，运行时 API 一致）
import { CALL_TYPE, type CallKitEvent } from '@easemob-community/callkit-core-v5'
import {
  attachCallStageHost,
  createUniappAppCallKit,
  type SDK5ChatClient,
  type UniappAppCallKit,
} from '@/uni_modules/em-callkit-app'

let callkit: UniappAppCallKit | null = null
let detachStage: (() => void) | null = null
let detachView: (() => void) | null = null
let onCallPage = false
const profileCache: Record<string, { nickname?: string, avatarURL?: string }> = {}

export async function attachCallKitToExistingClient(params: {
  client: SDK5ChatClient
  userId: string
  nickname?: string
  avatarURL?: string
  callPageUrl?: string
  onEvent?: (e: CallKitEvent) => void
}) {
  await detachCallKit()

  const callPageUrl = params.callPageUrl || '/pages/call/call'
  profileCache[params.userId] = {
    nickname: params.nickname || params.userId,
    avatarURL: params.avatarURL,
  }

  const instance = createUniappAppCallKit({
    client: params.client,
    rtcOwnership: 'component',
    userProfile: {
      userId: params.userId,
      nickname: params.nickname || params.userId,
      avatarURL: params.avatarURL,
    },
    resolveProfile: id => profileCache[id],
    onEvent: (event) => {
      const payload = event.payload as {
        callerUserId?: string
        callerInfo?: { nickname?: string, avatarURL?: string }
      }
      if (event.type === 'incomingCall' && payload.callerUserId && payload.callerInfo) {
        profileCache[payload.callerUserId] = payload.callerInfo
      }
      params.onEvent?.(event)
    },
  })

  // 1. 挂载 .vue ↔ .nvue 跨上下文事件桥中继
  detachStage = attachCallStageHost({
    callUi: instance.callUi!,
    core: instance.core,
    onClosed: () => {
      onCallPage = false
    },
  })

  // 2. 自动打开 .nvue 通话页
  detachView = instance.callUi!.onChange((view) => {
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

export async function inviteSingle(calleeUserId: string, callType: CALL_TYPE) {
  if (!callkit) throw new Error('CallKit 未挂载')
  const profiles = await callkit.imAdapter.fetchUserInfoById([calleeUserId]).catch(() => [])
  profiles.forEach((p) => {
    profileCache[p.userId] = { nickname: p.nickname, avatarURL: p.avatarURL }
  })
  await callkit.core.inviteCall({ calleeUserId, callType })
}

export async function detachCallKit() {
  detachView?.()
  detachStage?.()
  detachView = null
  detachStage = null
  onCallPage = false

  const current = callkit
  callkit = null
  await current?.dispose()
}
```

---

## RTC 所有权：两种模式二选一

通过 `createUniappAppCallKit` 底层接入时，`rtcOwnership` 支持两种互斥的声网引擎归属模式（**不可混用**）：

| 模式 | 配置方式 | 适用场景 |
|---|---|---|
| **`'component'`（推荐）** | `rtcOwnership: 'component'` | **使用插件内置的 `<em-call-stage>` 通话 UI**。Core 只负责信令，`callkit.callUi` 桥接层把入房指令翻译给内置 `.nvue` 舞台组件驱动媒体会话。 |
| **`'adapter'`** | 默认值 + 传入 `createRtcSession: () => new RtcCallSession()` | **完全弃用内置通话 UI，由宿主自绘通话页**。Core 通过 `AgoraAppRtcAdapter` 自动完成入房/推流/退房，宿主页面仅使用底层 `<em-call-video-view>` 渲染视频帧。 |

> [!WARNING]
> 使用内置 `<em-call-stage>` 时必须指定 `rtcOwnership: 'component'`。若同时开启 `AgoraAppRtcAdapter` 与内置舞台组件，两边会各自创建 `RtcCallSession` 重复加入同一频道，造成原生音视频冲突。
