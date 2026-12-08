# 常见报错与疑难排查手册

## 1. 初始化与连接类报错

### `[SDK5IMAdapter] ChatClient 未注册 ChatManager`
- **原因**：SDK 5 采用按需挂载 Manager 架构，初始化 `ChatClient` 时未传入 `ChatManager`。
- **解决**：
  ```ts
  import { ChatClient } from 'easemob-websdk'
  import { ChatManager } from 'easemob-websdk/managers/chat'
  import { UserInfoManager } from 'easemob-websdk/managers/user-info'

  const client = ChatClient.init({
    appKey: 'your#appkey',
    managers: [ChatManager, UserInfoManager],
  })
  ```

### `TypeError: 'get' on proxy: property 'chatManager' is a read-only and non-configurable data property...` 或 SDK 内部方法报 `Illegal invocation`
- **原因**：使用了 Vue 的 `ref(client)` 或 `reactive({ client })` 包装 `ChatClient` 实例，触发深度 `Proxy` 代理。
- **解决**：改为 `shallowRef<SDK5ChatClient | null>(null)` 或在赋值前套一层 `markRaw(client)`。

### `[useCallKitCore] core 未初始化`
- **原因**：
  1. 在 `<EasemobChatCallKitProvider>` 之外调用了 `useCallKit().call()`；
  2. 或者在挂载 `<EasemobChatCallKitProvider>` 的**同一个父组件**里立即调用了 `call()`，此时 Provider 的 `onMounted -> initCallKit()` 异步初始化尚未完成。
- **解决**：将调用 `useCallKit()` 的组件放在 `<EasemobChatCallKitProvider>` 的默认插槽内部（Provider 保证只有在 Core 装配完成后才挂载插槽子组件）。

### `[SDK5IMAdapter] 当前 SDK5 不支持 getRTCTokenInfo` / `getUserIdsWithRTCUids`
- **原因**：安装了 `easemob-websdk@4.x` 或传入了非 SDK 5 的客户端对象，或环信后台未为该 AppKey 开通音视频通话（RTC Token 下发）服务。
- **解决**：确认 `easemob-websdk` 版本为 `>=5.0.0 <6.0.0`，并在环信控制台确认已开通 RTC 音视频服务且绑定声网配置。

---

## 2. UI 显示与资料问题

### 通话弹窗样式错乱、铺满全屏或没有悬浮定位
- **原因**：忘记引入组件库 CSS。
- **解决**：在 `main.ts` 添加 `import '@easemob-community/callkit-vue3-v5/style.css'`。

### 来电弹窗或通话界面只显示 `userId`，不显示昵称和头像
- **排查清单**：
  1. 检查是否给 `<EasemobChatCallKitProvider>` 传了 `:get-user-info`（SDK 5 下必须自定义传入，或主动调用 `kit.setUserInfo`）。
  2. 检查头像属性名拼写：`setUserInfo` 用的是 **`avatarURL`**，而 `:get-user-info` 返回数组项用的是 **`avatarUrl`**。
  3. 呼叫等待阶段（对方尚未接听时），主叫侧只能通过本地已缓存的 `setUserInfo` 或 `:get-user-info` 获取被叫资料；对方接听后也会回传其本地缓存的 `calleeInfo`。

### 群聊中点击「邀请成员」列表为空
- **原因**：未向 `<EasemobChatGroupCall :members="groupMembers" />` 传入当前群的成员数组，或被叫接听群聊后未根据当前 `groupId` 加载群成员列表。
- **解决**：为 `EasemobChatGroupCall` 动态绑定当前活跃群聊的 `GroupMember[]`。

---

## 3. 音视频媒体与账号切换问题

### 接通后能看到画面但听不到对方声音（浏览器 Autoplay 策略拦截）
- **原因**：现代浏览器禁止在没有用户交互手势的页面自动播放有声媒体（例如被叫在其它标签页停留后切回，或自动接听场景）。
- **现象与解决**：组件库内置了自动检测，受阻时通话界面会展示「恢复声音」按钮；若自建提示条，可读取 `useCallKitCore().autoplayBlocked` 并在用户点击按钮时调用 `useCallKitCore().resumeAutoplay()`。

### 界面顶部提示「未检测到麦克风/摄像头」或「麦克风无输入」
- **原因**：
  1. 非 `https://` 或非 `localhost` 环境下，浏览器禁止访问 `navigator.mediaDevices`；
  2. 系统/浏览器权限被拒绝，或另一浏览器进程独占了物理摄像头（同一台电脑开两个不同浏览器互拨时常见，可点击控制栏齿轮切换虚拟设备或关闭一侧摄像头测试）。

### 退出登录或切换账号后，旧账号仍能收到来电或资料串号
- **原因**：直接调用了 `client.logout()`，但未把传给 `EasemobChatCallKitProvider` 的 `:chat-client` 置为 `null`（或未传入新 `client` 实例）。
- **解决**：
  - **登出**：先执行 `chatClient.value = null`（让 Provider 执行 `teardownCallKit()` 清理 Core、RTC 频道和全局资料缓存），再执行 `await oldClient.logout()`。
  - **切号**：新账号登录拿到新的 `SDK5ChatClient` 后直接赋给 `chatClient.value = nextClient`，Provider 会自动调用 `instance.updateClient(nextClient)` 摘除旧监听并作废在途资料请求。
