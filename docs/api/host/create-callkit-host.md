# createCallKitHost

App 端一站式托管入口，一次调用完成 `ChatClient` 初始化、Token 登录、`CallKitCore` 创建、`attachCallStageHost` 事件桥挂载以及来电/外呼自动打开通话页。

## 导入与签名

::: code-group

```ts [uni-app x]
import { createCallKitHost } from '@/uni_modules/em-callkit-app-x'
```

```ts [传统 uni-app]
import { createCallKitHost } from '@/uni_modules/em-callkit-app'
```

:::

## 配置参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `appKey` | `string` | 是 | 环信应用 AppKey（格式 `org#app`） |
| `userId` | `string` | 是 | 当前登录用户 ID |
| `token` | `string` | 是 | 环信 SDK 5 用户登录 Token |
| `nickname` | `string` | 否 | 当前用户在通话界面展示的昵称 |
| `defaultRtcAppId` | `string` | 否 | 声网 App ID 兜底值；默认优先由 SDK `getRTCTokenInfo()` 自动获取 |
| `callPageUrl` | `string` | 否 | 通话页路径，默认 `'/pages/call/call'` |
| `onNavigate` | `(url: string) => void` | 否 | 自定义路由跳转函数；不传时默认使用 `uni.navigateTo` |
| `onImConnectionChange` | `(event) => void` | 否 | IM 连接断开、恢复及断开原因回调 |
| `onEvent` | `(event) => void` | 否 | 通话事件回调，可用于日志与聊天话单生成 |
| `logger` | `(message: string, data?: unknown) => void` | 否 | Host 诊断日志回调 |

## 返回实例成员（`CallKitHost`）

| 成员 | 说明 |
| --- | --- |
| `inviteCall({ calleeUserId, callType })` | 发起 1v1 语音（`CALL_TYPE.AUDIO_1V1`）或视频（`CALL_TYPE.VIDEO_1V1`）外呼 |
| `inviteGroupCall({ groupId, participantIds, callType })` | 发起群语音（`CALL_TYPE.AUDIO_MULTI`）或群视频（`CALL_TYPE.VIDEO_MULTI`）外呼 |
| `fetchGroupMemberIds(groupId)` | 查询指定群内除当前用户外的成员 ID 数组 |
| `primeUserProfiles(userIds)` | 从环信 `UserInfoManager` 批量预热用户昵称与头像缓存 |
| `markCallPageClosed()` | 通话页异常退出后手动复位导航锁 |
| `dispose()` | 移除监听、销毁 CallKit 会话并登出 IM |
| `core` / `callUi` / `imAdapter` | 底层核心状态机、UI 桥接器与 IM 适配器引用 |

## 群呼选人

`inviteGroupCall` 返回 `Promise<number>`，结果为邀请人数，不代表接听人数。传入非空的成员 ID 数组时，Host 会去重并预加载资料。**省略数组或传入 `[]` 都会邀请全群其他成员**。取消选人时直接返回，参见[指定成员群呼](../../guide/calling#app-端群聊成员选择与资料预热)。

## 使用边界

若宿主聊天模块已在别处初始化并登录了 `ChatClient`，**严禁再调用 `createCallKitHost` 登录同一账号**（会导致双连接同端互踢），请改用 [`createUniappAppCallKit`](./create-uniapp-app-callkit)。切换账号或重复登录前必须先 `await host.dispose()`。
