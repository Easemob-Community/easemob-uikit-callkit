# 群聊接入与用户/群组资料配置详解

## 1. 用户与群组资料的三级优先级机制

`GlobalCallStore` 按**单个字段**（`nickname`、`avatarURL`、`groupName`、`groupAvatar`）维护资料来源等级，低优先级不会覆盖高优先级已有的非空值，但可以补全空字段：

1. **Level 3 — 业务显式注入（`explicit`，最高优先级）**
   通过 `kit.setUserInfo(userId, info)` 或 `kit.setUserInfoMap(map)` 主动写入。
2. **Level 2 — 信令随包携带（`signal`）**
   - 主叫发起 `call` / `groupCall` 时传入 `callerInfo`（若未传，会自动读取缓存中当前登录用户的资料随 `invite` 信令发送）；
   - 被叫调用 `kit.accept()` 时，会自动把本地缓存中当前登录用户的资料作为 `calleeInfo` 随 `answerCall` 回传给主叫。
3. **Level 1 — Provider 异步拉取（`provider`）**
   当缓存缺失字段时，自动调用 `<EasemobChatCallKitProvider :get-user-info="..." :get-group-info="..." />` 批量补全（内置账号切换代际保护，旧账号在途请求不会串号污染新账号）。

---

## 2. 注意头像字段名的大小写差异

接入时请严格区分两处类型签名：

| 使用位置 | 类型名 | 头像字段名 | 示例 |
|---|---|---|---|
| `kit.setUserInfo` / `kit.setUserInfoMap` / `call({ callerInfo })` | `UserInfo` | **`avatarURL`**（大写 `URL`） | `{ nickname: '张三', avatarURL: 'https://...' }` |
| Provider `:get-user-info` 返回数组项 | `UserInfoProvider` | **`avatarUrl`**（驼峰 `Url`） | `[{ userId: 'u1', nickname: '张三', avatarUrl: 'https://...' }]` |
| `<EasemobChatGroupCall :members="..." />` | `GroupMember[]` | **`avatarUrl`**（驼峰 `Url`） | `[{ userId: 'u1', nickname: '张三', avatarUrl: 'https://...' }]` |

---

## 3. 在 SDK 5 下实现 `:get-user-info` 的两种推荐方案

### 方案 A：使用环信 SDK 5 的 `UserInfoManager`
初始化 `ChatClient` 时注册 `UserInfoManager`，并向 Provider 传入 `getUserInfo`：

```ts
import type { SDK5ChatClient, UserInfoProvider } from '@easemob-community/callkit-vue3-v5'

export function createSDK5UserInfoProvider(
  getClient: () => SDK5ChatClient | null
): UserInfoProvider {
  return async (userIds: string[]) => {
    const client = getClient()
    if (!client?.userInfoManager || !userIds.length) return []

    const users = await client.userInfoManager.getUserInfoByAttribute({
      userIds,
      attributes: ['nickname', 'avatarUrl'],
    })

    return users.map((u) => ({
      userId: u.userId,
      nickname: u.nickname,
      avatarUrl: u.avatarUrl,
    }))
  }
}
```

> **提示**：建议在当前用户登录成功后，顺便调用一次 `kit.setUserInfo(currentUserId, { nickname, avatarURL })`。这样主叫拨打或被叫接听时，信令能直接把自己的昵称头像带给对端，对端无需等待异步请求即可秒级渲染。

### 方案 B：对接业务自有后端接口或用户 Store
如果用户昵称头像存在你自己的业务系统里（推荐）：

```ts
import type { UserInfoProvider, GroupInfoProvider } from '@easemob-community/callkit-vue3-v5'

const getUserInfo: UserInfoProvider = async (userIds) => {
  const res = await fetch('/api/users/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userIds }),
  })
  const list: Array<{ id: string; name: string; avatar: string }> = await res.json()
  return list.map((item) => ({
    userId: item.id,
    nickname: item.name,
    avatarUrl: item.avatar,
  }))
}

const getGroupInfo: GroupInfoProvider = async (groupIds) => {
  const res = await fetch('/api/groups/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ groupIds }),
  })
  const list: Array<{ id: string; name: string; icon: string }> = await res.json()
  return list.map((item) => ({
    groupId: item.id,
    groupName: item.name,
    groupAvatar: item.icon,
  }))
}
```

---

## 4. 群聊通话接入与通话中「追加邀请」

### 为什么必须传 `members` Prop？
环信 IM SDK 5 的 `ChatClient` 核心实例未捆绑群成员查询接口。`<EasemobChatGroupCall>` 在群通话界面顶部点击「邀请成员」按钮时，会从业务传入的 `:members` 列表中过滤掉已在通话中的成员，供用户勾选并触发 `inviteMoreParticipants`。

### 群聊完整数据配合方式

1. **挂载群聊组件并绑定响应式群成员**：
   ```vue
   <EasemobChatGroupCall
     :group-id="activeGroupId"
     :group-name="activeGroupName"
     :members="activeGroupMembers"
   />
   ```
   其中 `activeGroupMembers` 类型为 `GroupMember[]`：
   ```ts
   import type { GroupMember } from '@easemob-community/callkit-vue3-v5'

   const activeGroupMembers = ref<GroupMember[]>([
     { userId: 'alice', nickname: 'Alice', avatarUrl: 'https://...' },
     { userId: 'bob', nickname: 'Bob', avatarUrl: 'https://...' },
     { userId: 'carol', nickname: 'Carol', avatarUrl: 'https://...' },
   ])
   ```
2. **发起群通话**：
   `participantIds` 只需传**被邀请的其他群成员** `userId` 数组（无需包含当前登录者本人，Core 会自动把本人作为本地参与者加入会话）：
   ```ts
   await kit.groupCall({
     groupId: activeGroupId.value,
     groupName: activeGroupName.value,
     participantIds: ['bob', 'carol'],
     callType: 'video',
   })
   ```
3. **被叫端加入群聊时自动同步 `members`**：
   当用户作为**被叫**收到群聊来电并接听时，可在监听到 `groupCallAccepted` 或 `groupCallInit` 事件后，按事件 payload 中的 `groupId` 从业务接口加载该群成员列表并赋给 `activeGroupMembers`，确保被叫在通话中也能打开邀请面板邀请其他人。
