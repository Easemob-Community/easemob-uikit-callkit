# em-callkit-app

环信 CallKit 的 UniApp Android/iOS 适配插件，基于 `easemob-websdk 5.x` 和 `em-agora-rtc-uts`。

## 平台

- Android / iOS App
- Vue 3
- 必须使用 HBuilderX 自定义基座或正式包
- 不支持 H5、微信小程序和 HarmonyOS NEXT

## 依赖

插件不带预打包代码，依赖分两类：`uni_modules.dependencies` 由 HBuilderX 从插件市场自动安装；
npm 依赖（标准 `dependencies` / `peerDependencies`）不在 HBuilderX 的依赖检查范围内，需要在宿主项目根目录安装。

| 依赖 | 形态 | 谁装 |
|---|---|---|
| `em-callkit-app` | uni_modules 插件 | 复制/插件市场导入 |
| `em-agora-rtc-uts` | uni_modules 插件（UTS 原生） | HBuilderX 自动安装 |
| `@easemob-community/callkit-core-v5` | npm | **宿主** `npm i` |
| `easemob-websdk@^5` | npm | **宿主** `npm i` |

宿主漏装会在编译期直接报 `Cannot find module`。

> 为什么 websdk 必须宿主装：它在运行时被 `createCallKitHost` 直接调用
> （`ChatClient.init` + `ChatManager` / `UserInfoManager` / `GroupManager`），
> 由宿主控制版本才能和它自己的 IM 逻辑保持一致。

### 安装步骤

1. 从 DCloud 插件市场导入 `em-callkit-app`，检查其 `uni_modules.dependencies` 自动关联的 RTC 插件是否已下载。
2. 在宿主项目根目录安装 npm 依赖（HBuilderX 不会自动安装 npm 包）：

```bash
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.0"
```

3. 确认目录结构如下，且没有同时安装另一套 RTC 原生插件：

```text
uni_modules/
├── em-callkit-app
└── em-agora-rtc-uts
```

4. 在 `pages.json` 注册 `/pages/call/call`，可复制验证工程的 `pages/call/call.nvue`。
5. 制作包含 Agora RTC 的自定义基座或正式安装包。RTC 插件升级后必须重新制作基座。

当前发布清单版本为 1.0.7，配套验证的 RTC Release 为 1.1.1。后续升级以插件市场和 GitHub Release 的实际版本为准。

## 快速接入（推荐）

一个函数搞定「建 IM 连接 → 登录 → 创建 CallKit → 挂通话页中继 → 来电导航」：

```ts
import { createCallKitHost } from '@/uni_modules/em-callkit-app'

const host = await createCallKitHost({
  appKey: 'org#app',
  userId: 'user001',
  token,                       // SDK 5.x 只支持 token 登录
  callPageUrl: '/pages/call/call'
})

// 单聊
await host.inviteCall({ calleeUserId: 'user002', callType: 1 })
// 群聊：推荐只传用户勾选的成员；省略 participantIds 才会邀请全群（排除自己）
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: ['user003', 'user004'],
  callType: 2
})

// 退出时
await host.dispose()
```

内部固定 `rtcOwnership: 'component'`，宿主不需要创建 `RtcCallSession`，也不用自己写导航。

| 选项 | 说明 |
|---|---|
| `appKey` / `userId` / `token` | 必填 |
| `nickname` | 可选，通话页显示用 |
| `defaultRtcAppId` | 可选兜底。默认自动用 SDK 的 `getRTCTokenInfo()` 取 appId（与 Core 同源），一般不用配 |
| `callPageUrl` | 通话页路径，默认 `/pages/call/call` |
| `onNavigate` | 自定义导航（不用 `uni.navigateTo` 时传） |
| `onEvent` | 通话事件回调，可做日志/埋点 |

`host` 上还暴露 `core`、`callUi`、`imAdapter`、`fetchGroupMemberIds()`、`primeUserProfiles()`、`markCallPageClosed()`。

### 使用 AI 工具一键接入（内置 Skill）

插件包内置了标准 Agent Skill（`skills/em-callkit-app-integration/`），适用于 Claude Code、Cursor、Antigravity、Codex 等 AI 编程工具，包含新项目一站式接入与**已有环信 SDK 5 `ChatClient` 实例复用**两种标准模板：

1. **方式一（直接对话指定）**：在 AI 工具中发送指令：
   > 请阅读 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/SKILL.md` 并按照其中的步骤帮当前项目接入环信音视频通话。
2. **方式二（安装为项目级 Skill 自动识别）**：将目录复制到宿主项目根目录的 AI 技能目录：
   ```bash
   mkdir -p .agents/skills && cp -R uni_modules/em-callkit-app/skills/em-callkit-app-integration .agents/skills/
   ```

## 自己管 IM 连接（进阶）

如果你已经在别处初始化了 `ChatClient`，直接用底层 API：

```ts
import { ChatClient } from 'easemob-websdk'
import { ChatManager } from 'easemob-websdk/managers/chat'
import { UserInfoManager } from 'easemob-websdk/managers/user-info'
import { GroupManager } from 'easemob-websdk/managers/group'
import { createUniappAppCallKit } from '@/uni_modules/em-callkit-app'

const client = ChatClient.init({
  appKey: 'org#app',
  managers: [ChatManager, UserInfoManager, GroupManager]
})

await client.login({ userId, token })

const callkit = createUniappAppCallKit({
  client,
  rtcOwnership: 'component',
  userProfile: { userId, nickname }
})
```

此时通话页中继（`attachCallStageHost`）和导航需要你自己挂，参考 `createCallKitHost` 的实现。

## RTC 所有权：两种模式二选一

插件支持两种 RTC 归属，**不可同时使用**（组件内部会 `new RtcCallSession()`，与 `AgoraAppRtcAdapter` 各持一个会话，同时 join 同一频道属未定义行为）。

### 模式 A：`adapter`（默认，既有行为不变）

Core 通过 `AgoraAppRtcAdapter` 自动完成 join / publish / leave，宿主自己写通话页，媒体层用 `em-call-video-view`。

```ts
const callkit = createUniappAppCallKit({
  client,
  createRtcSession: () => new RtcCallSession()
})
```

### 模式 B：`component`（使用本插件内置通话 UI）

不创建 `AgoraAppRtcAdapter`，Core 只走信令；`callkit.callUi` 桥接层把 `shouldJoinRtc` 等事件翻译成本插件内置的 `agora-call-one-to-one` / `agora-call-group` 的 props 与命令。

```ts
const callkit = createUniappAppCallKit({
  client,
  rtcOwnership: 'component',
  defaultRtcAppId: 'your-agora-app-id', // 可选兜底；默认自动从 SDK 的 getRTCTokenInfo() 获取
  resolveProfile: (userId) => userCache[userId] // 可选：补全昵称头像
})
```

页面接入只有一种方式：**宿主推数据、页面发动作**。

原因：nvue 页面跑在原生渲染引擎的独立 JS 上下文里，**与 vue 页面的模块单例不共享**——
在 `index.vue` 里创建的 `callkit`，到 `call.nvue` 里 `getCallKit()` 一定是 `null`，
`globalData` / `vuex` 也只能过 JSON 可序列化的数据（函数、类实例过不去）。
视频又必须用 nvue 渲染，所以只能走事件总线。

```ts
// 登录成功后执行一次，logout 时调用返回的函数
const off = attachCallStageHost({
  callUi: callkit.callUi,
  core: callkit.core,
  onClosed: () => markCallPageClosed() // 复位「已经在通话页」的标记
})
```

页面侧：

```vue
<em-call-stage :view="view" :theme="theme"
  @accept="send('accept')" @refuse="send('refuse')" @hangup="send('hangup')" />
```

```js
onLoad() {
  uni.$on('em-callkit:view', this.handleView)
  uni.$emit('em-callkit:action', { type: 'ready' }) // 页面可能晚于事件创建，主动要一次快照
},
onUnload() {
  uni.$off('em-callkit:view', this.handleView)
  uni.$emit('em-callkit:action', { type: 'closed' })
},
send(type) {
  uni.$emit('em-callkit:action', { type })
}
```

动作协议：`ready`、`accept`、`refuse`、`hangup`、`audio-muted`、`video-muted`、`closed`。
事件名常量在 `src/ui/callStageHost.ts`（nvue 不支持 TS，页面里直接写字符串，保持一致即可）。

要点：

- `autoJoin` 恒为 `false`，入房由 `view.shouldJoin` 驱动，组件内部调 `ref.join()`。
- 被叫 `incomingCall` 时四个必填参数（`appId/channelName/token/uid`）已就绪，可以直接渲染并振铃。
- 主叫 `singleCallInvited` 时还没有 uid/token，不能入房；主叫拨出时会自动向宿主 SDK
  `getRTCTokenInfo()` 取 appId（与 Core 拉 token 同源），用独立 preview owner 先
  `startPreview` 展示本地画面（微信式“自己预览 + 等待接听”），接听后把引擎交棒给会话；
  该接口不可用时才退回「正在呼叫」遮罩，等 `shouldJoinRtc` 再渲染组件。
- 静音/摄像头仍可调 `core.toggleAudio()` / `core.toggleVideo()`，桥接层会同步到组件，失败时回滚状态机。
- 群聊时 `view.groupMode` 为 `true`，组件自动切到 `agora-call-group`。

## 一屏通话组件：`em-call-stage`

`components/em-call-stage/em-call-stage.nvue` 已经处理好：

- 单聊 / 群聊组件的切换与入房时机（`view.shouldJoin` → `ref.join()`）；
- 来电的**接听 / 拒绝**与呼出的**取消**（插件 UI 只管媒体，不管信令）；
- **铃音**：呼出播 `outgoing.mp3`、来电播 `incoming.mp3`，单聊和群聊走同一套判断；点接听后立刻停；
  插件的 `ringtone-enabled` 恒为 false，避免双响；
- 组件控制栏改静音后回传动作，由宿主回写 Core 状态机；
- 挂断 → `core.hangup()`，结束态由 Core 事件卸载组件；
- 群聊来电遮罩（`agora-call-group` 没有呼叫页）。

`components/em-callkit-app/em-callkit-app.nvue` 是同名入口组件（插件市场要求组件包内存在 `components/<插件ID>`），
内部直接复用 `em-call-stage`，props / 事件完全一致，按需选择任一即可。

| prop | 说明 |
|---|---|
| `view` | 通话快照（`CallViewProps`），必须 |
| `theme` | 透传 `AgoraCallTheme` |
| `groupColumns` | 群聊网格最大列数（1~4，默认 3；1~4 人平铺自适应最多 2 列，5 人起按本列数排列） |
| `acceptText` / `rejectText` | 操作条文案 |

事件：`accept`、`refuse`、`hangup`、`audio-changed`、`video-changed`、`error`、`closed`。

> `em-call-stage` 对本插件内置的 `agora-call-one-to-one` / `agora-call-group` 采用**显式 import**，
> 不再依赖 easycom 对 `uni_modules` 下 `.nvue` 的自动扫描——后者在部分 HBuilderX
> 版本或编译缓存下会漏，表现为 `Failed to resolve component`。

## 群聊音视频

组件层已经支持：`view.groupMode` 为 true 时自动切到 `agora-call-group`，宿主只管发起和收尾。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'

await callkit.core.inviteGroupCall({
  groupId: 'group_001',
  // 必须显式给出，Core 不会自己去查群成员
  participantIds: ['user_b', 'user_c'],
  // 2 = VIDEO_MULTI，3 = AUDIO_MULTI；误传单聊枚举会被当成单聊处理
  callType: CALL_TYPE.VIDEO_MULTI
})
```

链路说明：

- **主叫**：`inviteGroupCall` 同步走完 token → 建群会话 → 发群邀请，随后立刻 `singleCallInvited`（呼出中遮罩）→ `shouldJoinRtc` 入房，中途不用等别人接听。
- **被叫**：收到 `incomingCall`，`callType` 为 2/3，payload 额外带 `groupId` / `groupName` / `invitedMembers`；接听后 `answerCall(accept)`，主叫回 token 再 `shouldJoinRtc`。
- **群名显示**：`view.groupName` 优先，没有则退到主叫昵称，再退到「群聊通话」。
- **成员昵称**：依赖 `resolveProfile` 同步查缓存，异步来源请先 `fetchUserInfoById` 预热。

示例工程 `pages/index` 有现成入口：填群 ID 点「群语音 / 群视频」，会自动 `groupManager.getGroup(id).getMembers()` 拉全部成员（排除自己）后邀请。

> 群聊铃音与单聊一致：`em-call-stage` 自己播 `incoming.mp3` / `outgoing.mp3`，
> 因为 `agora-call-group` 没有振铃实现，主叫阶段 `agora-call-one-to-one` 也还没渲染。

## 可运行示例

`packages/callkit-uniapp-app` 本身就是可运行的 HBuilderX 工程（`App.vue` / `pages.json` / `pages/index` / `pages/call`），演示「登录 → 单聊外呼 / 群聊外呼 → 来电自动进通话页 → 挂断返回」全流程，可直接对照抄 `common/callkit.ts` 的接入方式。

`uni_modules/em-agora-rtc-uts` 是 UTS 原生插件，**必须打自定义调试基座**；标准基座会报 `Agora RTC 4.x not found` 并导致通话页白屏。

## 约束

- 一个 RTC Engine、一个活动频道。
- UID 必须是 0～2147483647 的整数。
- 视频必须使用 `.nvue` 原生视图。
- 不提供内置通话页面、后台保活、系统来电或 RTC Token 续期。
- 动态按用户/轨道订阅不支持，会显式 reject。
- 平台层不得手工处理 `shouldJoinRtc`、`shouldPublishTracks`、`shouldLeaveRtc`。

## 视频组件

`components/em-call-video-view/em-call-video-view.nvue` 封装 `agora-video-view`，提供：

- `uid`：本地为 0，远端为数字 UID
- `active`：离开通话时解绑原生视图
- `bind-error`：原生绑定失败事件

离开通话前必须解绑本地和远端视频，再销毁 RTC Session。

## 生命周期与账号切换

- 登录成功后创建 Host；重复登录前先 `dispose()` 旧实例。
- 退出账号时调用 `await host.dispose()`，确保先移除 IM 监听再登出，避免主动退出被误报为断连。
- 账号切换后不得沿用旧账号缓存的 RTC App ID、昵称头像或通话状态。
- 页面异常退出后调用 `host.markCallPageClosed()`，允许下一通来电再次自动导航。
- 自定义导航失败时，宿主需要复位导航占用状态。

## 权限与原生基座

Android RTC 插件提供权限声明，但宿主仍需在运行时申请麦克风、摄像头权限。iOS 宿主需要配置对应用途说明。权限被拒绝后，应引导用户到系统设置恢复，再重新启动预览或加入通话。

标准基座没有 Agora 原生模块。安装或更新 RTC 后，必须重新制作自定义基座并替换设备上的旧基座，否则可能出现 `Agora RTC 4.x not found`、预览黑屏或通话页白屏。

## 发布包内容

正式上传 DCloud 插件市场时，只发布组包生成的 `release/em-callkit-app` 目录。发布包应包含：

- `index.ts` 与公开 `src/**`。
- `.nvue` 组件和 `mixins/call-ui.js`。
- `static/**` 铃声和图标。
- `skills/em-callkit-app-integration/**` AI 快速接入技能与代码模板。
- `package.json`、本 README 和公开类型。

不得包含：示例 `pages/`、测试文件、`node_modules`、`unpackage`、`.DS_Store`、本机绝对路径、RTC 插件源码或另一平台的 UI 文件。

维护者在验证工程根目录执行：

```bash
pnpm typecheck
pnpm test
pnpm build:plugins
```

组包脚本会检查依赖、平台文件、公共源码一致性、缓存和本机路径。当前测试存在 8 项既有 `nvueBehavior.test.ts` 失败，发布前应修正测试或明确记录结论，不能宣称全部测试通过。

## 上架前验收清单

### 编译与安装

- [ ] 空白 UniApp Vue 3 工程可以从市场导入本插件。
- [ ] HBuilderX 自动下载且只下载匹配的 RTC 插件。
- [ ] 宿主安装两个 npm 依赖后编译无缺失模块。
- [ ] Android 和 iOS 自定义基座均包含 Agora 原生能力。
- [ ] 包内没有示例、测试、缓存、本机路径和重复 RTC 依赖。

### 一对一通话

- [ ] 语音和视频的主叫、被叫、接听、拒接、取消和挂断。
- [ ] 主叫预览、接听后的视图交接、远端画面和本地画面。
- [ ] 静音、摄像头开关、扬声器和摄像头切换。
- [ ] 异常结束、断网恢复、IM 重连和前后台切换。

### 群通话

- [ ] 显式选择的成员收到群语音或群视频邀请。
- [ ] 群成员加入、离开、无人接听和超时占位移除。
- [ ] 群视频网格、小窗、本地与远端视图正常。
- [ ] 群呼振铃、接听、挂断和连续多通通话正常。

### 市场包复核

- [ ] 使用市场实际下载包重新制作自定义基座并跑通核心流程。
- [ ] 更新记录、版本号、仓库地址和平台兼容性与 `package.json` 一致。
- [ ] 不将 typecheck、组包成功或文档完成描述为真机验收通过。



## 通话失败处理

从 1.0.7 开始需配套 CallKit Core V5 0.2.0 或兼容更新版本。发起单聊、群聊时请捕获 Promise 异常。凭证无效时不发送邀请，被叫获取凭证失败会回复拒接。没有服务端 App ID 时请提供 `defaultRtcAppId`。

- `createCallKitHost` 和 `attachCallStageHost` 支持 `onAcceptFailed(callId, error)` 和 `onEndFailed(callId, error)`。接听失败保留原振铃期限，结束信令发送失败仍会在本地结束，请以通话状态决定是否退场。
- 页面应原样转交通话快照。接听失败后组件根据 `acceptResetId` 自动恢复，自定义页面也可调用通话舞台的 `resetAccepting()`。如果页面维护结束按钮锁，请在 `endResetId` 变化时释放。
- 监听 `@join-failed` 获取 `{ callId, category, error }`，仅对仍匹配的通话处理。权限失败为 `permission`，鉴权失败为 `auth`，Token 过期或无效可进一步检查 `error.code`（109、110）或 `error.reason`（8、9）。主动取消不触发此事件。
- 通用 `error` 用于诊断，视频绑定错误可看 `error.operation`（`bindVideo`、`unbindVideo`）。媒体控制失败可监听 `media-command-failed`。避免在通用错误和入房失败两个回调里重复挂断。
- 不同 RTC UID 并行查询，同一 UID 的事件按顺序上报。查询超过 3 秒时先上报 UID，后续事件可重新查询。
