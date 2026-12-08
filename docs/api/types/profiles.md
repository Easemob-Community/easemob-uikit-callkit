# 用户与群组资料类型

## 类型定义

```ts
/** 用于 useCallKit().setUserInfo / setUserInfoMap / call({ callerInfo }) */
export interface UserInfo {
  nickname?: string
  avatarURL?: string
}

/** 用于 <EasemobChatGroupCall :members="..." /> */
export interface GroupMember {
  userId: string
  nickname?: string
  avatarUrl?: string
}

/** 用于 <EasemobChatCallKitProvider :get-user-info="..." /> */
export type UserInfoProvider = (
  userIds: string[],
) => Promise<Array<{
  userId: string
  nickname?: string
  avatarUrl?: string
}>>

/** 用于 <EasemobChatCallKitProvider :get-group-info="..." /> */
export type GroupInfoProvider = (
  groupIds: string[],
) => Promise<Array<{
  groupId: string
  groupName?: string
  groupAvatar?: string
}>>
```

## 字段命名对照

| 接口 / Prop | 类型 | 头像属性名 |
| --- | --- | --- |
| `useCallKit().setUserInfo` / `setUserInfoMap` / `callerInfo` | `UserInfo` | **`avatarURL`**（大写 `URL`） |
| App 端 `createUniappAppCallKit({ userProfile, resolveProfile })` | `UserProfile` | **`avatarURL`**（大写 `URL`） |
| Web Provider `:get-user-info` 返回项 | `UserInfoProvider` | **`avatarUrl`**（驼峰 `Url`） |
| Web 群聊 `<EasemobChatGroupCall :members="..." />` | `GroupMember[]` | **`avatarUrl`**（驼峰 `Url`） |
