# useGroupCallStore

读取群组多人音视频通话的响应式状态、实时在会成员列表与格式化通话计时。

## 导入与上下文

```ts
import { useGroupCallStore } from '@easemob-community/callkit-vue3-v5'

const groupStore = useGroupCallStore()
```

## 常用只读状态与 Getters

| 成员 | 说明 |
| --- | --- |
| `isInGroupCall` | 当前是否处于群聊通话会话中 |
| `groupId` / `groupName` | 当前群聊通话关联的群组 ID 与群名称 |
| `participantList` | 群通话实时参与者数组（含成员入会状态与音视频开启态） |
| `formattedDuration` | 格式化后的群通话计时字符串（如 `'12:08'`） |

## 使用边界

发起群呼与中途追加邀请成员请调用 [`useCallKit()`](/callkit/api/composables/use-callkit) 的 `groupCall()` 与 `inviteMoreParticipants()`，不要直接向 `participantList` 推入元素。
