---
title: Vue 3 组件参考
description: "@easemob-community/callkit-vue3-v5 全部通话 UI 组件的 Props、事件与行为说明。"
---

# Vue 3 组件参考

`@easemob-community/callkit-vue3-v5` 提供 1 个根上下文装配组件与 5 个开箱即用的通话 UI 组件。

## 组件总览

| 组件名 | 职责说明 | 挂载位置 |
|---|---|---|
| `EasemobChatCallKitProvider` | 根上下文组件：装配 `CallKitCore`、`WebRtcService`、铃声与 IM 监听 | 应用根布局（全局挂载一次） |
| `EasemobChatSingleCall` | 1v1 音视频通话大窗 + 最小化悬浮小窗（自动显隐） | `Provider` 内部 |
| `EasemobChatGroupCall` | 群组多人音视频大窗（宫格 / 主视频切换）+ 最小化小窗（自动显隐） | `Provider` 内部 |
| `InvitationNotification` | 被叫来电通知弹窗（展示主叫资料与接听/拒绝按钮，自动显隐） | `Provider` 内部 |
| `DeviceSelector` | 摄像头与麦克风设备选择弹层（控制栏已内置，亦可独立复用） | `Provider` 内部按需使用 |
| `EasemobChatMiniWindow` | 通用可拖拽最小化悬浮窗 | `Provider` 内部按需使用 |

---

## `EasemobChatCallKitProvider`

所有通话组件与 `useCallKit` Composable 的根上下文提供者。当 `:chat-client` 置为 `null`（退出登录）时，Provider 会自动销毁状态机、摘除 IM 消息监听并离开声网频道；重新赋值为新账号实例后自动重建。

### Props

#### `chatClient`

- **类型**：`SDK5ChatClient`（必填）
- **说明**：已完成登录、且在 `ChatClient.init` 时注册了 `ChatManager` 的 `easemob-websdk` `5.x` 实例。必须通过 `shallowRef` 或 `markRaw` 传入。

#### `agoraAppId`

- **类型**：`string`（可选）
- **说明**：声网 RTC App ID。不传时默认由环信服务端 `getRTCTokenInfo` 动态返回；运行期变更会自动同步到 `WebRtcService`。

#### `agoraClient`

- **类型**：`IAgoraRTCClient`（可选）
- **说明**：注入业务已有的声网客户端实例。空闲态下立即替换生效，若当前正处于通话中则待挂断后自动切换。

#### `initConfig`

- **类型**：`CallKitV5InitConfig`（可选）
- **说明**：全局初始化配置项，各字段定义如下：

| 字段 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `debug` | `boolean` | `false` | 开启调试日志（等价于 `LogLevel.DEBUG`） |
| `logLevel` | `LogLevel` | 自动 | 显式控制 UI 与 Core 日志级别：`ERROR` / `WARN` / `INFO` / `DEBUG` / `VERBOSE`，优先级高于 `debug` |
| `enableRingtone` | `boolean` | `true` | 是否启用来电/去电 WebAudio 合成提示音（浏览器标签页隐藏时自动静音停铃） |
| `draggable` | `boolean` | `true` | 通话大窗与最小化悬浮窗是否支持鼠标/触控拖拽 |
| `resizable` | `boolean` | `true` | 窗口尺寸调整开关 |
| `inviteTimeout` | `number` | `30000` | 呼叫邀请无应答超时时间（单位：毫秒） |

#### `getUserInfo`

- **类型**：`(userIds: string[]) => Promise<Array<{ userId: string; nickname?: string; avatarUrl?: string }>>`（可选，强烈推荐配置）
- **说明**：当本地资料缓存缺失用户昵称或头像时触发批量异步查询。

#### `getGroupInfo`

- **类型**：`(groupIds: string[]) => Promise<Array<{ groupId: string; groupName?: string; groupAvatar?: string }>>`（可选）
- **说明**：批量查询群组名称与群头像。

#### `isMiniCore`

- **类型**：`boolean`（可选，默认 `false`）
- **说明**：精简 SDK 模式兼容标记。

---

## `EasemobChatSingleCall`

一对一音视频通话窗口，内置本地与远端大小画面切换、静音、摄像头开关、设备选择、最小化小窗以及浏览器自动播放受阻时的「恢复声音」提示条。

- **自动显隐机制**：主叫发起呼叫或双方接通进入通话时自动显示；被叫振铃阶段不显示大窗，由 `<InvitationNotification />` 接管来电提醒。**请勿在外部包裹 `v-if`**。

### Props

| Prop | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `targetUser` | `string` | 自动推断 | 对端用户 ID，默认自动从 Core 当前会话读取 |
| `type` | `'audio' \| 'video'` | 自动推断 | 通话媒体类型，默认自动从 Core 当前会话读取 |
| `backgroundImage` | `string` | `undefined` | 语音通话或视频等待态的自定义背景图片 URL |
| `enableRingtone` | `boolean` | `true` | 是否允许当前组件播放呼叫提示音 |

### Events

| 事件名 | 回调参数 | 说明 |
|---|---|---|
| `callStarted` | `()` | 通话正式接通开始计时时触发 |
| `callEnded` | `()` | 通话挂断或结束时触发 |
| `callCanceled` | `()` | 通话在接通前取消时触发 |

---

## `EasemobChatGroupCall`

群组多人音视频通话窗口（同时导出别名 `EasemobChatMultiCall`），支持多人视频宫格布局（`VideoGrid`）与主讲大画面布局（`MainVideoLayout`）切换、成员邀请抽屉以及最小化悬浮条。

### Props

| Prop | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `members` | `GroupMember[]` | `[]` | 当前群成员列表 `Array<{ userId: string; nickname?: string; avatarUrl?: string }>`，供通话中点击「邀请成员」弹层筛选未入会成员 |
| `groupId` | `string` | 自动推断 | 群组 ID，默认从 Core 会话状态读取 |
| `groupName` | `string` | 自动推断 | 群组显示名称，优先使用该值或 `getGroupInfo` 查询结果 |

> [!NOTE]
> 群聊窗口最小化后仅展示实时通话时长与在会人数，不渲染缩略视频画面以节省浏览器解码开销。

---

## `InvitationNotification`

被叫来电通知卡片，固定浮动于视口右上角，自动识别「单聊语音 / 单聊视频 / 群聊音视频」来电，展示主叫头像、昵称与接听/拒绝操作按钮。

- **Props**：无（零配置，直接放置在 `<EasemobChatCallKitProvider>` 内即可）。

---

## `DeviceSelector` 与 `EasemobChatMiniWindow`

- **`DeviceSelector`**：摄像头与麦克风选择弹层，已在 `EasemobChatSingleCall` 与 `EasemobChatGroupCall` 的底部控制栏中默认集成，一般无需单独挂载。
- **`EasemobChatMiniWindow`**：通用最小化悬浮窗组件，支持 `@expand`（点击还原大窗）与 `@close`（点击挂断关闭）事件，适合自建自定义通话皮肤时复用。
