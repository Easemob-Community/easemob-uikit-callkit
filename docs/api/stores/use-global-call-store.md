# useGlobalCallStore

管理跨单聊与群聊共享的用户/群组三级资料缓存、窗口最小化状态（`isMinimized`）以及全局初始化配置。

## 导入与上下文

```ts
import { useGlobalCallStore } from '@easemob-community/callkit-vue3-v5'

const globalStore = useGlobalCallStore()
```

## 常用成员

| 成员 | 说明 |
| --- | --- |
| `isMinimized` | 当前通话窗口是否收起为最小化悬浮窗 |
| `userInfoMap` / `groupInfoMap` | 已缓存的用户资料与群组资料字典（按三级来源等级合并） |
| `initConfig` | 当前生效的全局配置快照（`draggable`、`enableRingtone`、`inviteTimeout` 等） |

## 使用边界

业务显式写入用户昵称与头像时，优先调用 [`useCallKit().setUserInfo()`](/callkit/api/composables/use-callkit) 或 `setUserInfoMap()`，以确保写入最高优先级（`explicit`）来源标记。
