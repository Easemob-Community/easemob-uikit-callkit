---
name: em-callkit-app-integration
description: >-
  Guides AI coding assistants to integrate the Easemob CallKit SDK 5 UniApp App plugin (em-callkit-app)
  into a traditional UniApp Android/iOS (Vue 3 + .nvue) project. Covers environment validation, npm dependency installation,
  two host integration modes (standalone createCallKitHost vs reusing an existing easemob-websdk 5.x ChatClient),
  registering pages/call/call.nvue with its cross-context JSON event bridge, 1v1 and group audio/video calling,
  user profile pre-warming, native permissions (manifest.json app-plus Android permissions & iOS privacy descriptions),
  and custom debug base verification.
  Activate when the user asks to integrate, setup, configure, or troubleshoot em-callkit-app, Easemob CallKit in UniApp App,
  or audio/video calling in a Vue 3 / .nvue App project.
---

# `em-callkit-app` 快速接入指南（AI Skill）

本 Skill 用于指导 AI 助手在 **传统 UniApp App（Android / iOS，Vue 3 + `.nvue` 原生渲染页）** 宿主工程中一次性正确接入环信音视频通话插件 `em-callkit-app`。

执行接入前请严格按以下 **6 个步骤** 顺序检查与实施，并遵守文末的 **禁止事项**。

---

## Step 1：宿主环境与插件依赖预检

在修改任何代码前，先检查宿主项目根目录：

1. **确认平台与页面类型**：
   - 检查 `manifest.json` 与 `pages/`：目标项目必须是 **传统 uni-app App（Android API 21+ / iOS 16+，`"vueVersion": "3"`，支持 `.nvue` 原生页面，HBuilderX 4.0+）**。
   - **不支持** Web/H5、微信小程序、鸿蒙 NEXT 或 Vue 2；若宿主是 `.uvue` / Vapor 的 **uni-app x** 工程，也不适用本插件（应提示用户改装 UniApp X 专用的 CallKit 插件）。若宿主为上述不匹配平台，立即停止并告知用户。
2. **确认 `uni_modules` 插件**：
   - 确认存在 `uni_modules/em-callkit-app`。
   - 确认存在匹配的原生 RTC 插件 `uni_modules/em-agora-rtc-uts`（由 DCloud 插件市场自动拉取或随工程提供）。
   - **冲突排查**：确保 `uni_modules/` 下**没有**同时放入另一套 UniApp X 专用的 RTC 原生插件（避免两个原生 Agora SDK 冲突）。

---

## Step 2：安装并对齐宿主 npm 依赖

HBuilderX 只会自动下载 `uni_modules.dependencies`，**不会**自动安装 npm 依赖。检查宿主根目录 `package.json`（若无 `package.json` 则先 `npm init -y`）：

1. 确保存在并安装以下两个依赖：
   ```bash
   npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
   ```
2. **单一 SDK 实例约束**：如果宿主已经安装了 `easemob-websdk`，确认其主版本为 `5.x`，不要在子目录重复安装另一份 `easemob-websdk`。

---

## Step 3：识别宿主 IM 状态并创建 CallKit 服务层

先在宿主代码库中搜索 `easemob-websdk` 或 `ChatClient.init`，判断宿主是否已经自行维护了环信 IM 登录连接，**二选一**实施：

### 模式 A：宿主尚未接入 IM（推荐，使用 `createCallKitHost` 一站式托管）

适用场景：新项目，或希望由 CallKit 直接完成 `ChatClient` 初始化、Token 登录、断线监听与通话页自动跳转。

- 参考模板：[templates/host-standalone.ts](./templates/host-standalone.ts)
- 核心要点：
  - 使用 `createCallKitHost({ appKey, userId, token, nickname, callPageUrl: '/pages/call/call', ... })`（SDK 5 仅支持 Token 登录；若业务是密码登录，需先调服务端接口换取 Token）。
  - 内部已固定 `rtcOwnership: 'component'`、自动挂载 `attachCallStageHost` 并在来电/外呼时自动调用 `uni.navigateTo`。
  - 切换账号或退出登录前**必须**调用 `await host.dispose()`，防止双 IM 连接与双 RTC 所有者并存。

### 模式 B：宿主已有 `easemob-websdk` 5.x `ChatClient` 实例（复用现有连接）

适用场景：宿主聊天业务已经初始化并登录了 `ChatClient`。**严禁**再调用 `createCallKitHost` 创建第二个 `ChatClient` 登录同一账号（会导致同端互踢或信令分流）。

- 参考模板：[templates/host-existing-client.ts](./templates/host-existing-client.ts)
- 核心要点：
  1. 确保宿主原有的 `ChatClient.init` 已注册所需 Managers：
     ```ts
     import { ChatManager } from 'easemob-websdk/managers/chat'
     import { UserInfoManager } from 'easemob-websdk/managers/user-info'
     import { GroupManager } from 'easemob-websdk/managers/group'
     // ChatClient.init({ appKey, managers: [ChatManager, UserInfoManager, GroupManager] })
     ```
  2. 在宿主 IM 登录成功后，调用 `createUniappAppCallKit` 并**显式指定 `rtcOwnership: 'component'`**，然后挂载 `attachCallStageHost` 与 `callUi.onChange` 自动导航：
     - 详见 [templates/host-existing-client.ts](./templates/host-existing-client.ts) 中的完整导航锁（`onCallPage`）与用户资料缓存封装。
  3. 宿主切换账号重新登录新 `ChatClient` 时调用 `callkit.updateClient(nextClient)`；宿主退出登录前调用卸载函数与 `await callkit.dispose()`。

> 若宿主业务代码使用纯 `.js` 而非 `.ts`，将模板中的 TypeScript 类型标注去掉后保存为 `.js` 即可，运行时 API 完全一致。

---

## Step 4：创建 `.nvue` 通话页并注册路由（必须包含跨上下文事件桥）

在传统 UniApp App 中：
1. **原生视频必须由 `.nvue` 页面渲染**（普通 `.vue` WebView 页面无法承载 Agora 原生视频视图）；
2. **`.nvue` 与 `.vue` 运行在两个独立的 JS 上下文**：在 `.vue` / 服务层创建的 `host` 或 `callkit` 模块单例，在 `call.nvue` 里读取永远是 `null`；且跨上下文通信只能传递 JSON 可序列化数据，**严禁传递类实例（`host` / `core` / `RtcCallSession`）**；
3. **`.nvue` 页面不支持 TypeScript 语法**：`<script>` 必须使用标准 JS Options API（不要写 `lang="ts"`，也不要 `import` `.ts` 常量文件）。

按以下两步落地通话页：

1. **创建 `pages/call/call.nvue`**：
   - 直接基于完整模板创建：[templates/call.nvue](./templates/call.nvue)
   - **不可省略的关键机制**：
     - 显式导入并注册 `.nvue` 组件：`import EmCallStage from '@/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue'`，不要依赖 easycom 自动扫描（部分 HBuilderX 版本对 `uni_modules` 下 `.nvue` 漏扫会报 `Failed to resolve component`）。
     - `onLoad` 时监听 `'em-callkit:view'` 并立即发送 `{ type: 'ready' }` 到 `'em-callkit:action'` 拉取初始快照，避免页面打开晚于来电事件导致白屏。
     - 按 `pageCallId` 锁定当前通话，当 `view.visible` 变为 `false` 时调用 `uni.navigateBack()`。
     - `onBackPress` 拦截系统返回键并发送 `{ type: 'back', callId }`，由 Host 判断拒接或挂断。
     - 页面关闭或 `onUnload` 时发送 `{ type: 'closed', callId }`，通知 Host 释放导航占用锁（并在异常退出时兜底挂断通话）。
     - 样式中的 `.page` 与 `.stage-wrap` 必须保持 `flex: 1; display: flex; flex-direction: column;`，否则 `.nvue` 下子视图高度会坍缩。

2. **在宿主 `pages.json` 中注册路由**：
   ```json
   {
     "path": "pages/call/call",
     "style": {
       "navigationBarTitleText": "通话中",
       "navigationStyle": "custom",
       "app-plus": {
         "bounce": "none",
         "titleNView": false
       }
     }
   }
   ```

---

## Step 5：接入拨号业务入口与用户资料预热

### 5.1 一对一语音 / 视频外呼

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

// 一对一语音
await callkitHost.inviteCall({
  calleeUserId: 'target_user_id',
  callType: CALL_TYPE.AUDIO_1V1
})

// 一对一视频
await callkitHost.inviteCall({
  calleeUserId: 'target_user_id',
  callType: CALL_TYPE.VIDEO_1V1
})
```

### 5.2 群语音 / 群视频外呼

群聊推荐先拉取群成员（或结合业务群成员选择器），显式传入 `participantIds`（注意：服务端仅向在线且能接收实时消息的被邀请成员投递，无离线群呼补投）：

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

// 1. 可选：拉取群内除自己以外的成员列表供用户勾选
const memberIds = await callkitHost.fetchGroupMemberIds(groupId)
// 2. 发起群视频（群语音用 CALL_TYPE.AUDIO_MULTI）
await callkitHost.inviteGroupCall({
  groupId,
  participantIds: selectedUserIds, // 省略则默认邀请全群成员（排除自己）
  callType: CALL_TYPE.VIDEO_MULTI
})
```

### 5.3 用户昵称与头像预热（同步缓存机制）

`CallUiBridge` 查询昵称和头像是**同步读取**缓存的：
- 模式 A 的 `inviteCall` / `inviteGroupCall` 内部会自动调用 `primeUserProfiles` 从环信 `UserInfoManager` 预热。
- 若宿主的头像昵称存在**自有业务服务器**而非环信用户属性中，请在呼叫前或收到 `incomingCall` / `groupCallInit` 时提前写入自定义资料缓存（如模式 B 的 `setCallUserProfile` / `getCustomProfile`），或调用 `primeUserProfiles(userIds)`。

---

## Step 6：原生权限配置与真机自定义基座检查

### 6.1 检查宿主 `manifest.json` 原生模块与权限配置

检查宿主根目录 `manifest.json` 中的 `app-plus` 节点，确保已声明 `Camera` / `Microphone` 模块、Android 音视频及蓝牙音频路由权限、以及 iOS 摄像头与麦克风隐私用途描述（缺少 iOS 隐私描述会导致真机采集直接崩溃或提审被拒）：

```json
"app-plus": {
  "nvueStyleCompiler": "uni-app",
  "modules": {
    "Camera": {},
    "Microphone": {}
  },
  "distribute": {
    "android": {
      "permissions": [
        "<uses-permission android:name=\"android.permission.INTERNET\"/>",
        "<uses-permission android:name=\"android.permission.ACCESS_NETWORK_STATE\"/>",
        "<uses-permission android:name=\"android.permission.ACCESS_WIFI_STATE\"/>",
        "<uses-permission android:name=\"android.permission.CAMERA\"/>",
        "<uses-permission android:name=\"android.permission.RECORD_AUDIO\"/>",
        "<uses-permission android:name=\"android.permission.MODIFY_AUDIO_SETTINGS\"/>",
        "<uses-permission android:name=\"android.permission.WAKE_LOCK\"/>",
        "<uses-permission android:name=\"android.permission.BLUETOOTH\" android:maxSdkVersion=\"30\"/>",
        "<uses-permission android:name=\"android.permission.BLUETOOTH_CONNECT\"/>"
      ]
    },
    "ios": {
      "privacyDescription": {
        "NSCameraUsageDescription": "视频通话需要使用摄像头",
        "NSMicrophoneUsageDescription": "语音/视频通话需要使用麦克风"
      }
    }
  }
}
```

### 6.2 提醒开发者制作自定义基座（必做提示）

完成代码接入后，**必须明确告知开发者**：
1. HBuilderX **标准基座不包含 Agora 原生模块**（直接运行会出现 `Agora RTC 4.x not found`、预览黑屏或通话页白屏）。
2. 必须在 HBuilderX 中重新执行 **运行 → 运行到手机或模拟器 → 制作自定义调试基座**，卸载手机上的旧基座后使用新自定义基座运行（RTC 插件升级后也必须重打基座）。
3. 本插件不包含系统级后台保活、PushKit/CallKit 系统来电界面、杀进程离线唤醒及长通话 RTC Token 自动续期。

---

## 🚫 AI 接入红线（禁止事项自检清单）

生成完代码后，逐条核对以下红线：

- [ ] **禁止把通话页建成 `.vue` 或在 `.nvue` 中写 TypeScript**：通话页必须是 `pages/call/call.nvue`，且 `<script>` 只能使用纯 JS（不要加 `lang="ts"`）。
- [ ] **禁止只引 `<em-call-stage>` 而不写事件桥**：`pages/call/call.nvue` 必须完整处理 `em-callkit:view` 和 `em-callkit:action`（含 `ready`、`back` 与 `closed`）。
- [ ] **禁止跨页面/跨上下文传递非序列化实例**：不要试图在 `call.nvue` 里 `import` 宿主的 `getCallKitHost()` 单例，也不要通过 URL 参数、`globalData` 或 `uni.$emit` 传递 `host`、`core` 或 `RtcCallSession` 实例。
- [ ] **禁止双 RTC 所有者并存**：使用内置 `em-call-stage` UI 时，`rtcOwnership` 必须为 `'component'`；业务代码**不要**额外 `new RtcCallSession()`，也**不要**手动监听 `shouldJoinRtc` / `shouldLeaveRtc` 去调 RTC 接口。
- [ ] **禁止双 IM 实例抢同一账号**：已有 `ChatClient` 的项目必须走模式 B（`createUniappAppCallKit`），严禁再用 `createCallKitHost` 重复登录。
- [ ] **禁止同时绑定两个 `uid=0` 原生视频视图**：除非完全弃用 `em-call-stage` 自研 UI，否则不要在通话页外层再挂载 `<agora-video-view :uid="0" />` 或 `<em-call-video-view :uid="0" />`。
