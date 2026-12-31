# em-callkit-app

> **1.1.2 升级提示**　修复 `onAttempt` 回调未转发和浮层键盘监听解绑问题。从 1.1.0 或 1.1.1 升级无需更新 Core、RTC 插件或重新制作自定义基座。
>
> **从 1.0.x 升级**　传统 uni-app 请使用 HBuilderX 5.34 或更高版本。业务 API 请从 `@/uni_modules/em-callkit-app/index` 导入。插件根路径供 UTS 使用。请同步更新通话页模板并重做自定义基座。

环信 CallKit 的 UniApp Android/iOS 适配插件，基于 `easemob-websdk 5.x` 和 `em-agora-rtc-uts`。

## 通话语言

插件默认使用简体中文。传入 `language: 'system'` 后，插件读取设备语言，监听运行时语言变化，并在回到前台时重新读取。也可固定为 `zh-CN`、`zh-TW` 或 `en`。`zh-Hant`、港澳台地区的繁体中文和英语地区变体会匹配对应语言包。没有匹配语言时回退到简体中文。

```ts
const host = await createCallKitHost({
  appKey, userId, token,
  language: 'system',
  languagePacks: {
    en: { accept: 'Pick up', invite: 'Invite ({count})' },
    'zh-TW': { groupIncomingVoice: '{name} 邀請你加入群組語音通話' }
  }
})
```

通话中可调用 `host.setLanguage('en')` 切换，调用 `host.setLanguage('system')` 恢复跟随。`host.getLanguage()` 返回当前配置，例如 `system`。切换只影响 CallKit，设置随宿主实例释放。复用现有 IM 连接时向 `attachCallKitToClient` 传入相同选项，调用模板中的 `setCallLanguage`。

`languagePacks` 支持自定义语言代码和部分覆盖。优先使用地区包，其次是基础语言包，最后使用匹配的内置文案。完整键名见 `src/ui/messages.ts` 的 `CallMessages`，请保留 `{name}` 和 `{count}` 占位符。显式传给组件的 `acceptText`、`rejectText` 优先级最高。昵称、群名、业务自绘内容和 SDK 原始错误不参与翻译。

升级时合并 `skills/em-callkit-app-integration/templates/call.nvue`，自建页面请将包含 `messages` 的完整 `view` 传给 `em-call-stage`。已有的语言包与 `themeMode` 可独立组合。

## 通话主题

`themeMode` 仅支持 `dark`（默认）和 `light`，控制来电悬浮栏、通话小窗和邀请面板。一对一和群通话全屏页默认保持深色。

```ts
const host = await createCallKitHost({
  appKey, userId, token,
  themeMode: 'dark',
  theme: { accentColor: '#345edf' } // 可选，优先于浅色和深色预设
})
```

升级时请移除旧的 `themeMode` 系统跟随配置，或指定固定主题。语言配置保持独立。

通话中可调用 `host.setThemeMode('light')`，调用 `host.setThemeMode('dark')` 恢复深色。`host.getThemeMode()` 返回配置模式。复用已有 IM 连接时，向 `attachCallKitToClient` 传相同选项，使用模板的 `setCallThemeMode` 切换。

升级时请同步合并 `skills/em-callkit-app-integration/templates/call.nvue` 到通话页。自建页面需将 `view.theme` 传给 `em-call-stage` 的 `theme` 属性，并根据 `view.theme.surfaceAppearance || view.theme.appearance` 调整状态栏。保留旧页写死的颜色会覆盖动态配色。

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
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

3. 确认目录结构如下，且没有同时安装另一套 RTC 原生插件：

```text
uni_modules/
├── em-callkit-app
└── em-agora-rtc-uts
```

4. 在 `pages.json` 注册 `/pages/call/call`，可复制验证工程的 `pages/call/call.nvue`。
5. 制作包含 Agora RTC 的自定义基座或正式安装包。RTC 插件升级后必须重新制作基座。

当前发布清单版本为 1.1.2，使用 RTC 插件 1.1.3 或更高版本，原生小窗由 CallKit 提供，首次接入或从 1.0.x 升级需重新制作自定义基座。后续升级以插件市场和 GitHub Release 的实际版本为准。

## 快速接入（推荐）

使用独立 Host 管理 IM 登录、通话中继和导航。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app/index'

const host = await createCallKitHost({
  appKey: 'org#app',
  userId: 'user001',
  token,                       // SDK 5.x 只支持 token 登录
  callPageUrl: '/pages/call/call'
})

// 分别绑定到单聊视频、群视频和退出登录操作
const startVideo = () => host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1
})
const startGroupVideo = () => host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: ['user003', 'user004'],
  callType: CALL_TYPE.VIDEO_MULTI
})
const beforeLogout = () => host.dispose()
```

Host 固定使用 `rtcOwnership: 'component'` 并自动导航。默认全屏模式由组件管理 RTC。启用小窗时，通过 `miniWindow.createSession` 提供会话工厂。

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

## 复用已有 IM 连接

已有登录态时，将 [已有 IM 模板](./skills/em-callkit-app-integration/templates/host-existing-client.ts) 复制到业务工程的 `common/host-existing-client.ts`。在现有 IM 初始化处注册 `ChatManager`，群成员选择需要 `GroupManager`，读取用户资料需要 `UserInfoManager`。

```ts
import { attachCallKitToClient, detachCallKit } from '@/common/host-existing-client'

const kit = await attachCallKitToClient({
  client,
  currentUser: { userId, nickname },
  callPageUrl: '/pages/call/call',
  // ...windowOptions
})

// 在业务退出登录或切换账号前调用
async function beforeLogout() {
  await detachCallKit()
}
```

模板调用 `createUniappAppCallKit` 并指定 `rtcOwnership: 'component'`，随后只挂载一次 `attachCallWindow`。它负责页面导航、事件中继和窗口切换。`detachCallKit()` 先销毁窗口，再释放 CallKit，IM 登出仍由业务负责。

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

使用 [完整通话页模板](./skills/em-callkit-app-integration/templates/call.nvue)。`.nvue` 与 `.vue` 的 JS 上下文独立，事件桥只传递可序列化快照和动作。Host、Core 和 RTC 会话保留在各自的上下文中。

从路由参数 `ckPage` 取得 `pageId`，先订阅 `em-callkit:view`，再通过 `em-callkit:action` 发送 `{ type: 'ready', pageId }`。只处理匹配的页面快照。绑定当前 `callId` 后，接听、挂断、媒体操作和 `closed` 都携带 `callId` 与 `pageId`。卸载时移除监听并只上报一次 `closed`。

保留 `@invite-action="sendAction('group-invite', $event)"`。系统返回时优先关闭选人面板，接听处理中拦截返回。允许收起且已配置 `backToMinimize` 时进入小窗，其余场景交给宿主处理 `back`。升级时同步替换通话页模板。自定义页面在导航失败时通过 `cancel-collapse` 原样回传 `pageId`、`callId` 和本次 `collapseId`，收到宿主的 `collapse: false` 后清除 `shrinking`。这样迟到的失败回调不会打断下一次收起。

收起后 3.5 秒未收到 `closed` 时，宿主检查页面栈。确认通话页已退出就完成收起，否则恢复全屏。原生小窗恢复全屏后 5 秒未收到页面 `ready` 时回到小窗。进入后台暂停这两项检查，回到前台重新计时。

要点：

- `autoJoin` 恒为 `false`，入房由 `view.shouldJoin` 驱动，组件内部调 `ref.join()`。
- 被叫收到 `incomingCall` 即可振铃。凭证可能仍未就绪，等 `shouldJoinRtc` 下发有效入房参数。
- 主叫收到 `singleCallInvited` 时先等待接听。主叫拨出时会自动向宿主 SDK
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

事件：`accept`、`refuse`、`hangup`、`audio-changed`、`video-changed`、`invite-action`、`rtc-report`、`join-failed`、`media-command-failed`、`error`。`closed` 由通话页在卸载时上报。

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

示例工程 `pages/index` 有现成入口：填群 ID 点「群语音 / 群视频」，先拉取成员，再按勾选名单发起邀请。

> 群聊铃音与单聊一致：`em-call-stage` 自己播 `incoming.mp3` / `outgoing.mp3`，
> 因为 `agora-call-group` 没有振铃实现，主叫阶段 `agora-call-one-to-one` 也还没渲染。

## 可运行示例

`packages/callkit-uniapp-app` 本身就是可运行的 HBuilderX 工程（`App.vue` / `pages.json` / `pages/index` / `pages/call`），演示「登录 → 单聊外呼 / 群聊外呼 → 前台来电栏 → 接听 → 收起和恢复 → 挂断返回」全流程，可直接对照抄 `common/callkit.ts` 的接入方式。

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
- `native.js`、`native.d.ts` 与 `utssdk/**` 原生小窗。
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

组包脚本会检查依赖、平台文件、公共源码一致性、缓存和本机路径。发布前请确认自动化测试和双端真机验收通过。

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

从 1.0.7 开始需配套 CallKit Core V5 0.2.0 或兼容更新版本。发起单聊、群聊时请捕获 Promise 异常。预取凭证失败仍可发送邀请或接听。Core 在入房前重试，若再次失败，宿主会提示用户并挂断匹配的通话。没有服务端 App ID 时请提供 `defaultRtcAppId`。

SDK5 适配层优先按毫秒时间戳解析 `expireAt`，兼容 10 位秒级时间戳和 1 至 604800 秒的相对有效期。零值、负值、格式异常和已过期的时间戳均视为无效。通过 `logger` 查看 `[RTC] credential expiry` 中的原值、解析方式和剩余毫秒数，以及入房、连接状态和远端视频状态。这些诊断字段不包含 Token。

- `createCallKitHost` 和 `attachCallWindow` 支持 `onAcceptFailed(callId, error)` 和 `onEndFailed(callId, error)`。接听失败保留原振铃期限，结束信令发送失败仍会在本地结束，请以通话状态决定是否退场。
- 页面应原样转交通话快照。接听失败后组件根据 `acceptResetId` 自动恢复，自定义页面也可调用通话舞台的 `resetAccepting()`。如果页面维护结束按钮锁，请在 `endResetId` 变化时释放。
- 监听 `@join-failed` 获取 `{ callId, category, error }`，仅对仍匹配的通话处理。权限失败为 `permission`，鉴权失败为 `auth`，Token 过期或无效可进一步检查 `error.code`（109、110）或 `error.reason`（8、9）。主动取消不触发此事件。
- 通用 `error` 用于诊断，视频绑定错误可看 `error.operation`（`bindVideo`、`unbindVideo`）。媒体控制失败可监听 `media-command-failed`。避免在通用错误和入房失败两个回调里重复挂断。
- 不同 RTC UID 并行查询，同一 UID 的事件按顺序上报。查询超过 3 秒时先上报 UID，后续事件可重新查询。

## 群语音和群视频通话中邀请成员

使用 `createCallKitHost` 返回的 Host 时，只有省略 `participantIds` 才会邀请全群。显式传入空数组会报错。直接调用 Core 时必须提供非空成员列表。成员查询按游标翻页，每页请求 200 人。若游标重复、缺失或读取 100 页后仍有下一页，查询失败，避免用残缺名单发送邀请。

发送追加邀请时关闭面板不会取消请求。重新打开仍能看到发送状态，失败后可以重试。

入房后点击右上角带有人数和人像加号的按钮，选择群成员并点击「邀请」。可跨页多选，也可以再次邀请尚未接听的成员。已接听、已入房的成员和自己不会出现在选项中。按系统返回键先关闭选人面板，当前通话继续。

使用 `createCallKitHost` 时已注册 `GroupManager`。复用已有 IM 客户端时请注册 `GroupManager`，并使用 `attachCallWindow` 统一管理通话窗口。升级已有通话页时，请同步本插件 `skills` 下的通话页模板，特别是舞台的 `@invite-action="sendAction('group-invite', $event)"` 以及 `onBackPress` 中对 `view.invitePicker` 的处理。

## 前台来电栏和通话小窗

两个功能可独立开启。默认全屏来电，关闭小窗。请先更新通话页为本插件 `skills` 下的 `call.nvue` 模板，再把以下选项传给 `createCallKitHost` 或已有 IM 模板的 `attachCallKitToClient`。

```ts
import { RtcCallSession } from '@/uni_modules/em-agora-rtc-uts/session'
const incomingRingtone = plus.io.convertLocalFileSystemURL('_www/uni_modules/em-callkit-app/static/ringtones/incoming.mp3')

const windowOptions = {
  incomingCallMode: 'banner' as const,
  incomingRingtone,
  miniWindow: {
    enabled: true,
    mode: 'auto' as const,
    createSession: () => new RtcCallSession(),
    draggable: true,
    snapToEdge: true,
    backToMinimize: true,
    defaultPosition: 'top-right' as const
  }
}
```

### 原生通话小窗

`miniWindow.mode` 只影响接通后收起的通话。省略或设为 `page` 沿用原有页面实现，`auto` 优先使用可用的原生能力且不跳转设置，`native` 在 Android 用户主动收起时提供悬浮窗授权入口，每通电话最多提示一次。程序调用 `minimize()` 不触发授权。拒绝、无权限声明、基座未包含 CallKit 原生模块或原生窗口不可用时回退页面，再无页面宿主时尝试恢复全屏。请保留原页面配置用于降级和来电横幅。

原生小窗可通过 `miniWindow.icons` 分别设置单聊语音 `voice`、群聊语音 `groupVoice` 和视频无画面时的占位图 `video`。每项独立可选，支持项目静态路径（如 `/static/call/voice.png`）、纯 Base64 或带 `data:image/png;base64,` 前缀的图片。建议使用方形 PNG。不请求网络图片。未配置、文件读取超时或图片解码失败时，该项使用插件默认图标。页面小窗及来电横幅保持原样。

```ts
// 放在 miniWindow 内，与 mode 和 createSession 同级
icons: {
  voice: '/static/call/voice.png',
  groupVoice: '/static/call/group.png',
  video: videoIconBase64  // 业务提供的 Base64 字符串
}
```

请使用配套的 RTC 1.1.3 或更高版本。原生小窗由 CallKit 的 `utssdk` 实现，直接复用 RTC 的视频渲染接口。从 1.0.x 升级时将业务导入路径改为 `@/uni_modules/em-callkit-app/index`，插件根路径留给 UTS 原生接口。首次接入或从 1.0.x 升级时，请重新制作包含 CallKit 和 Agora 的自定义基座并重新打包发行，仅更新 JS 无法添加原生模块。

- Android 8+ 使用 TYPE_APPLICATION_OVERLAY，具备跨应用显示能力。只在需要该功能的宿主 `manifest.json` 的 `app-plus.distribute.android.permissions` 声明 `<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />`。插件自身不合入该权限。系统设置返回后重新检查授权。需要严格限制在应用内时请在 Android 选择 `page`。
- iOS 小窗挂载于通话所在 UIWindow，复用当前引擎渲染远端 UIView。仅用于前台，不启用系统 PiP 或后台摄像头。
- 宿主监听应用前后台。如运行环境缺少 uni.onAppShow / uni.onAppHide，在 App.vue 的应用显示和隐藏回调中分别执行 `uni.$emit('em-callkit:app-show')` 和 `uni.$emit('em-callkit:app-hide')`。不要在页面生命周期中发送。应用退后台移除原生窗，回到前台根据当前通话重建。
- 原生小窗支持拖动、吸边、计时、主题、静音与摄像头状态、群人数和远端选流。视频不可用时使用图标。恢复全屏等待小窗解绑确认，导航失败允许再次点击。切页无需重新入房。


使用 `rtcOwnership: 'component'`。已有 IM 模板通过 `attachCallWindow` 统一导航和中继，不要再挂一份 `attachCallStageHost` 或 RTC Adapter。自定义 `onNavigate(url)` 必须保留 `ckPage` 查询参数，导航失败时抛错或返回拒绝的 Promise。退出账号前先销毁窗口宿主。

每个业务页和 TabBar 页在 `pages.json` 的 `style.app-plus.subNVues` 注册一个独立子窗。复制 `skills` 下的 `overlay.nvue` 模板，按页面替换子窗 ID 和路径。模板、配置与注册函数的 ID 必须一致。示例使用自定义导航栏。

```json
[{
  "id": "call-overlay-index",
  "path": "pages/call/overlay",
  "style": { "position": "absolute", "width": "1px", "height": "1px", "background": "transparent" }
}]
```

```ts
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { registerCallSurface } from '@/uni_modules/em-callkit-app/index'
const surface = registerCallSurface('call-overlay-index')
onShow(surface.show)
onHide(surface.hide)
onUnload(surface.dispose)
```

**CallKit 1.1.2 需使用 `em-agora-rtc-uts` 1.1.3 或更高版本。** Agora iOS SDK 由 RTC 插件内部引用，CallKit 无需重复声明 Pod。

点来电栏主体展开全屏，点红绿按钮拒接或接听。接通后点左上角缩小，拖动小窗松手吸边，点按恢复。宿主可调用 `minimize()`、`restore()`、`getWindowMode()`。当前页没有可用浮层时回退到全屏。小窗需要 `createSession`，会话在首次入房时创建，收起时仅解绑画布。群视频优先显示选中且有画面的远端成员，Core 提供发言状态时优先发言者，否则保持现有可用画面。绑定失败可点头像恢复全屏。仅支持应用内前台，未接入锁屏通知或系统画中画。

### 小窗模式的会话管理

启用小窗后，宿主负责入退房、媒体命令、应用前后台预览切换和资源释放。单聊视频外呼先等待全屏页完成本地预览交接。收起或恢复页面只切换画布与事件订阅。挂断会立即锁定窗口操作，信令发送不依赖退房回执。短暂重连会显示“重连中”，RTC 明确报告连接失败时宿主结束本次通话。开启视频后预览失败会关闭采集，若关闭也失败则结束通话。

业务已具备声量检测时，可提供 `miniWindow.subscribeActiveSpeaker(callId, update)`。使用 `update(远端RTC数字UID)` 通知发言者，传 0 清空，函数应返回退订方法。选中的可用远端画面优先。发言者切换间隔至少 3 秒，当前画面不可用时立即重选。当前配套 RTC 插件没有提供音量事件，未接入该选项时依赖 Core 已有状态和稳定画面兜底。

当前页没有可用浮层时，宿主会尝试打开全屏页，连续导航失败最多尝试 3 次。可通过 `onNavigationFailed(error, callId)` 记录异常或提供业务恢复入口。页面再次显示后可重新尝试。画布解绑失败会有限重试，仍失败时保留可点击的小窗。
