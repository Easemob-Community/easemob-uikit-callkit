# 通话状态与舞台快照

## `CallKitStateSnapshot`（Web）

由 [`useCallKit().getState()`](/callkit/api/composables/use-callkit) 返回的统一即时快照：

```ts
export interface CallKitStateSnapshot {
  isGroup: boolean            // 是否为群聊通话
  isInCall: boolean           // 是否已正式接通处于通话中
  status: CALL_STATUS         // 当前状态机枚举
  callId: string              // 当前通话唯一标识
  callType: 'audio' | 'video' // 媒体类型
  peerUserId: string          // 单聊对端 userId（群聊为空字符串）
  groupId: string             // 群聊 groupId（单聊为空字符串）
  audioEnabled: boolean       // 本地麦克风是否开启
  videoEnabled: boolean       // 本地摄像头是否开启
  duration: number            // 当前已通话秒数
}
```

## `CallViewProps`（App JSON 事件桥快照）

App 宿主通过 `em-callkit:view` 推送给 `<em-call-stage :view="view" />` 的纯 JSON 可序列化快照：

```ts
export interface CallViewProps {
  visible: boolean
  callId: string
  appId: string
  channelName: string
  token: string
  uid: number
  mediaType: 'audio' | 'video'
  callDirection: 'outgoing' | 'incoming'
  ringing: boolean
  shouldJoin: boolean
  groupMode: boolean
  groupId: string
  groupName: string
  remoteName: string
  remoteAvatar: string
  groupParticipants: Array<Record<string, any>>
  groupRtcProfiles: Record<string, { nickname?: string; avatarURL?: string }>
  groupWaiting: boolean
  initialAudioMuted: boolean
  initialVideoMuted: boolean
  audioMuted: boolean
  videoMuted: boolean
  audioCommandId: number
  videoCommandId: number
}
```

## `AgoraCallTheme`（App 舞台主题）

```ts
export interface AgoraCallTheme {
  backgroundColor?: string
  textColor?: string
  mutedTextColor?: string
  accentColor?: string
  dangerColor?: string
  placeholderBackgroundColor?: string
}
```
