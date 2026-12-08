# useSingleCallStore

读取 1v1 单聊通话的响应式状态、媒体开启态与格式化计时文本。

## 导入与上下文

```ts
import { useSingleCallStore } from '@easemob-community/callkit-vue3-v5'

const singleStore = useSingleCallStore()
```

需在 `EasemobChatCallKitProvider` 上下文内读取。

## 常用只读状态与 Getters

| 成员 | 说明 |
| --- | --- |
| `callStatus` | 当前单聊状态枚举（`CALL_STATUS`） |
| `callId` / `peerUserId` | 当前单聊通话 ID 与对端用户 ID |
| `callType` | 媒体类型（`'audio'` 或 `'video'`） |
| `formattedCallDuration` | 格式化后的实时通话时长字符串（如 `'02:15'`） |
| `localAudioEnabled` / `localVideoEnabled` | 本地麦克风与摄像头当前开启状态 |

## 使用边界

仅做只读展示消费；接听、静音、挂断等操作请统一通过 [`useCallKit()`](/callkit/api/composables/use-callkit) 触发。
