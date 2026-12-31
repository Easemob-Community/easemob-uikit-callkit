# CallKit UniApp X 蒸汽模式验证工程

本工程用于验证 `em-callkit-app-x` 在 UniApp X 蒸汽模式（Vapor）下的接入、编译和真机通话行为。当前工程保持 `uni-app-x.vapor=true`，使用 `.uvue` 页面、`composables/useCallUi.ts` 和 `em-agora-rtc-uts-x`。

本目录是**验证工程，不是第二份长期手工维护源**。CallKit 公共源码、平台 UI 和发布脚本统一维护在 `../callkit-uniapp-app`，本工程消费组包脚本同步过来的 `uni_modules/em-callkit-app-x`。

## 通话语言验证

示例在 `common/callkit.ts` 启用 `language: 'system'`。登录后可调用 `getCallKit()?.setLanguage('en')`，另可传 `zh-CN`、`zh-TW` 或 `system`。在通话页、来电悬浮栏、邀请面板和小窗检查文案及计时。示例登录页和业务弹窗由应用自行管理。

## 通话主题验证

示例默认使用深色。调用 `getCallKit()?.setThemeMode('light')` 或 `getCallKit()?.setThemeMode('dark')` 切换来电悬浮栏、小窗和邀请面板的外观。确认全屏通话保持深色，切换系统外观时插件配色不变。

## 1. 插件与依赖

| 项目 | 当前配置 |
|---|---|
| CallKit 插件 | `em-callkit-app-x` 1.1.0 |
| RTC 插件 | `em-agora-rtc-uts-x` 1.1.3 |
| IM SDK | `easemob-websdk` 5.x |
| Core | `@easemob-community/callkit-core-v5` 0.2.1 |
| HBuilderX / uni-app x | 5.34 或兼容的更新版本 |
| Android | API 21 及以上 |
| iOS | iOS 16 及以上 |
| 页面与组件 | `.uvue` |
| 当前渲染模式 | Vapor，`vapor-render-target=bytecode` |

传统 UniApp/nvue 工程不要使用本插件，应选择 `em-callkit-app` 和与其匹配的传统 RTC 插件。一个 App 中只能保留一套 RTC 原生插件，不能同时安装两个 RTC 包。

## 2. 能力边界

支持目标：

- 一对一语音和视频通话。
- 群语音和群视频通话。
- 主叫本地预览、被叫振铃、接听、拒接、取消和挂断。
- 静音、摄像头开关、扬声器、摄像头切换。
- 本地和远端原生视频、群视频网格和小窗拖动。
- IM 断连与恢复、Core 信令桥接、通话页自动导航。
- RTC 入房等待、15 秒超时、Session 状态机和 Engine owner 隔离。

当前不包含：

- H5、小程序、鸿蒙 NEXT、Vue 2 和传统 nvue。
- 后台通话保活、系统来电、Android 后台服务、iOS CallKit/PushKit。
- 应用进程被杀后的来电唤醒。
- RTC Token 自动续期。
- 按用户或按轨道动态订阅/退订。

上架前仍须分别完成 Android/iOS 真机验收，不能用 typecheck 代替。

## 3. 安装与初始化

在本工程或业务宿主中安装 npm 依赖：

```bash
npm install
```

新业务工程需要在项目根目录安装 npm 依赖（HBuilderX 只自动安装 uni_modules 依赖，不会安装 npm 包）：

```bash
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

从插件市场导入 `em-callkit-app-x` 后，检查 `uni_modules.dependencies` 是否自动得到 `em-agora-rtc-uts-x`，并确认 `node_modules` 中存在 `@easemob-community/callkit-core-v5`。

标准 HBuilderX 基座没有 Agora 原生模块。必须使用自定义调试基座或正式 App 包，并在 RTC 插件更新后重新制作基座。

## 4. 保持 Vapor 配置

`manifest.json` 中以下配置不能为了排错而关闭：

```json
{
  "uni-app-x": {
    "vapor": true,
    "styleIsolationVersion": "2",
    "vapor-render-target": "bytecode",
    "vapor-default-script-lang": "ts"
  }
}
```

如果需要验证标准模式，应复制独立构建配置或明确记录切换过程，验证后恢复 Vapor 基线。不能用标准模式通过来推断 Vapor 也通过。

## 5. 目录结构

```text
callkit-uniappX-app/
├── common/callkit.ts                 # Host 单例、登录、群呼封装和断连提示
├── pages/index/index.uvue            # 单聊、群聊和成员选择入口
├── pages/call/call.uvue              # Vapor 通话页与事件桥
├── uni_modules/em-callkit-app-x/     # 由主维护源同步的发布候选包
│   ├── components/                   # 仅 .uvue 组件
│   ├── composables/useCallUi.ts      # X RTC Session 与 UI 状态入口
│   ├── src/                          # 共享 IM、Core、Host、UI Bridge
│   ├── static/                       # 图标与铃声
│   ├── readme.md                     # X 插件用户接入说明
│   └── package.json                  # 固定依赖 em-agora-rtc-uts-x
├── uni_modules/em-agora-rtc-uts-x/   # GitHub Release 同步的 RTC 插件
├── .rtc-release-lock.json            # RTC 版本、ZIP 和文件树基线
└── manifest.json                     # Vapor 工程配置
```

不要在本目录长期手工修改 `em-callkit-app-x` 后又覆盖回主维护源。确需修复时，应先把变更落实到主维护源，再重新组包同步。

## 6. Host 快速接入

`common/callkit.ts` 是完整参考实现。业务也可以直接调用插件公开 Host API：

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app-x/index'

const host = await createCallKitHost({
  appKey: 'org#app',
  userId: 'user001',
  token: 'SDK5_TOKEN',
  nickname: '当前用户',
  callPageUrl: '/pages/call/call',
  onImConnectionChange: event => {
    console.log('[IM]', event.state, event.reason)
  },
  onEvent: event => {
    console.log('[CallKit]', event.type)
  }
})

await host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1
})
```

单聊语音使用 `CALL_TYPE.AUDIO_1V1`。Host 内部固定 `rtcOwnership: 'component'`，宿主不要再创建第二个 `RtcCallSession` 或 `AgoraAppRtcAdapter`。

### 主要配置

| 选项 | 说明 |
|---|---|
| `appKey` / `userId` / `token` | 必填；SDK 5 使用 token 登录 |
| `nickname` | 当前用户通话昵称 |
| `defaultRtcAppId` | 可选兜底；默认优先通过 SDK `getRTCTokenInfo()` 获取 |
| `callPageUrl` | 默认 `/pages/call/call` |
| `onNavigate` | 可选自定义导航；默认 `uni.navigateTo` |
| `onImConnectionChange` | IM 断连、恢复和原因回调 |
| `onEvent` | 通话事件和埋点回调 |
| `logger` | Host 诊断日志回调 |

退出登录或销毁宿主会话时：

```ts
await host.dispose()
```

重复登录前先销毁旧 Host，避免旧 IM 监听、RTC owner 或账号缓存残留。

## 7. 群聊成员邀请

推荐先拉取群成员并展示选择列表，再只邀请用户勾选的成员：

```ts
const members = await host.fetchGroupMemberIds('group_001')
const selectedUserIds = members.slice(0, 2) // 示例；业务应使用实际选择结果

await host.primeUserProfiles(selectedUserIds)
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: selectedUserIds,
  callType: CALL_TYPE.VIDEO_MULTI
})
```

群语音使用 `CALL_TYPE.AUDIO_MULTI`。`participantIds` 省略时会邀请全部群成员（排除自己），需要精确邀请时必须显式传入。被叫不在邀请列表、当时不在线或 WebSocket 被系统挂起时，可能收不到实时群呼邀请；登录后没有可靠离线补投。

## 8. 通话页接入

插件不自动注册宿主页面。`pages.json` 必须注册：

```json
{
  "path": "pages/call/call",
  "style": {
    "navigationBarTitleText": "通话",
    "navigationStyle": "custom",
    "disableScroll": true
  }
}
```

页面使用显式组件导入：

```ts
import EmCallStage from '@/uni_modules/em-callkit-app-x/components/em-call-stage/em-call-stage.uvue'
```

完整的 `pages/call/call.uvue` 还负责：

- 监听 `em-callkit:view`，接收可序列化通话快照。
- 页面加载后发送 `em-callkit:action` 的 `ready`，主动补取快照。
- 将 `accept`、`refuse`、`hangup`、`audio-muted`、`video-muted` 等用户动作回传宿主。
- 处理 `media-command-failed`、`rtc-event` 和页面关闭。
- 页面卸载时移除监听并发送 `closed`。
- 通过 `callId` 和来自 `ckPage` 的 `pageId` 隔离通话和页面，保留 `group-invite` 与小窗收起事件。

推荐直接复制本工程完整通话页，不要只复制组件标签。不要通过页面参数或事件总线传 Host、Core、Session 等类实例。

### 前台来电栏、通话小窗与追加邀请

使用 `createCallKitHost` 返回的 Host 时，只有省略 `participantIds` 才会邀请全群。显式传入空数组会报错。直接调用 Core 时必须提供非空成员列表。成员查询按游标翻页，每页请求 200 人。若游标重复、缺失或读取 100 页后仍有下一页，查询失败，避免用残缺名单发送邀请。

发送追加邀请时关闭面板不会取消请求。重新打开仍能看到发送状态，失败后可以重试。

[Demo 宿主](./common/callkit.ts) 已启用 `incomingCallMode: 'banner'` 和 `miniWindow.enabled`。直接使用插件时默认全屏，按需开启这两项。接入细节见 [插件说明](./uni_modules/em-callkit-app-x/readme.md) 和 [集成 Skill](./uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/SKILL.md)。

在 `pages/index/index.uvue` 根容器末尾、滚动区域外放置 `<em-call-overlay :active="surfaceActive" />`。用 `onShow` 激活，`onHide` 停用。每个可接听的业务页和 TabBar 页都需要同样的浮层。

使用 `createCallKitHost` 或复用已有客户端的 `attachCallWindow`。启用小窗时，`miniWindow.createSession` 提供会话工厂，宿主管理入房、退房和媒体开关。收起与恢复只切换页面和画布。自定义导航要保留 `ckPage`，当前页没有浮层时回退到全屏。

群语音和群视频入房后共用右上角人数与人像加号按钮。人数统计自己和已入房的远端成员。点击整个按钮可跨页多选、重邀未接听成员，列表排除本人及已接听或已入房成员。追加邀请沿用原 `callId`、频道和媒体类型，使用 `inviteMoreParticipants`，不要重新发起群呼。

若接听后只有计时没有画面，先区分信令接通与 RTC 入房。查看 `callError` 的 `payload.type` 和 `payload.context.phase`。`prefetch` 失败时保留振铃，Core 会在入房前补取。`join` 阶段的 `rtcTokenFetchFailed` 或 `rtcUidMissing` 由宿主提示并挂断匹配的通话。通过 `logger` 查看 `[RTC] credential expiry` 的 `raw`、`format` 和 `expireIn`，再核对 `joinChannelSuccess` 与 `remoteVideoStateChanged`。避免记录 Token 和完整事件载荷。

## 9. 与主维护源同步

以下命令在 `../callkit-uniapp-app` 中执行：

```bash
# 生成传统与 X 两套发布包
pnpm build:plugins

# 组包并同步到本验证工程
node scripts/build-dual-plugins.mjs --sync-x
```

同步后应满足：

- `uni_modules/em-callkit-app-x` 与主维护源的 `release/em-callkit-app-x` 逐文件一致。
- 包内只有 `.uvue` 和 composable，没有 `.nvue` 或 mixin。
- `package.json` 的目录、name、id 都是 `em-callkit-app-x`。
- 只依赖 `em-agora-rtc-uts-x`。
- 包内 README 是 X 专用说明，不是传统 nvue 文档。
- 不包含测试、示例页面、缓存、`.DS_Store` 或本机绝对路径。

## 10. RTC Release 更新

在主维护源执行：

```bash
# 检查两个验证工程的远端版本与本地修改
pnpm rtc:check

# 更新两个验证工程
pnpm rtc:update

# 只更新 UniApp X
node scripts/sync-rtc-release.mjs --target uniappx

# 明确允许远端覆盖本地修改
node scripts/sync-rtc-release.mjs --target uniappx --force
```

脚本从 `Easemob-Community/easemob-agora-UniApp-demo` 的 GitHub Releases 发现最新正式标签，校验 ZIP、插件 ID 和版本，备份旧目录并更新 `.rtc-release-lock.json`。

本地文件树与锁定基线不一致时默认停止更新。RTC 更新后必须重新制作自定义基座，再执行原生真机回归。

## 11. 静态验证

```bash
# 本工程
pnpm typecheck

# 主维护源
cd ../callkit-uniapp-app
pnpm typecheck
pnpm test
pnpm build:plugins
```

1.1.0 组包前，App 插件的 349 项自动化测试全部通过。原生音视频、悬浮栏和小窗仍需在真机上验证。

## 12. 真机验收矩阵

### 窗口与邀请验收

- [ ] 用两个账号测试单聊语音和视频。前台来电可展开、接听或拒接，对方取消后浮层消失。
- [ ] 全屏收起后切换业务页，拖动并恢复小窗。声音连续，静音和摄像头状态一致，挂断后摄像头释放。
- [ ] 用第三个群成员分别验收群语音和群视频。确认右上角人数随入房变化，追加邀请沿用原频道和媒体类型，返回键只关闭选人面板。
- [ ] 模拟凭证预取失败后补取成功、补取仍失败两种情况。后者应提示并结束当前通话，计时停止，下一通可正常发起。

### 一对一和群通话共同项

- 语音、视频的主叫、被叫、接听、拒接、取消、挂断和异常结束。
- 群成员精确邀请、部分加入、无人接听、主动离开和超时移除。
- 主叫预览、接听后视图交接、本地和远端画面。
- 静音、摄像头开关、扬声器、切摄像头。
- 断网恢复、IM 重连、RTC 断线、前后台和连续多通通话。
- 权限拒绝、权限恢复、退出登录和账号切换。

### X 原生视图专项

- 标准模式和 Vapor 分别验证。
- Android 和 iOS 分别验证。
- 显式 `.uvue` 视频组件生效，不命中 UTS 兼容模式组件。
- `uid=0` 本地画面显式绑定，且没有第二个视图同时绑定。
- 原生视图未就绪时绑定重试有效。
- 离开通话先解绑视图，再销毁 Session/Engine。
- 群视频小窗拖动、占位移除和视图回收正常。
- iOS 原生视图没有遮挡关键操作按钮。

### 市场新装专项

1. 创建空白 UniApp X 工程并导入市场版 `em-callkit-app-x`。
2. 确认只自动下载 `em-agora-rtc-uts-x`。
3. 安装 `easemob-websdk` 并注册 `.uvue` 通话页。
4. 制作自定义基座，分别验证标准模式和 Vapor。
5. 跑通一对一与群通话核心流程。

## 13. 发布说明

发布时使用主维护源的 `release/em-callkit-app-x`，不要直接上传整个验证工程。发布前检查：

- 版本号、更新记录、仓库地址和平台声明一致。
- RTC 对应市场版本已经可下载。
- 发布包 README 完整覆盖安装、通话页、Host、群呼、权限和故障排查。
- 组包、typecheck、真机矩阵和市场新装均有明确结果。
- 未完成的真机或市场验收入实记录，不写成已通过。

两个 CallKit 插件使用不同市场 ID、独立版本和更新记录，不能相互覆盖。

## 14. 常见故障

### `Agora RTC 4.x not found`

通常是使用标准基座、旧自定义基座或 RTC 插件未完整安装。重新安装正确 RTC 并制作新基座。

### 本地预览黑屏或 `bind-error`

检查 `uid=0` 是否重复绑定、是否显式绑定、本地视频是否启用，以及接听后旧预览视图是否及时解绑。

### 通话页一直准备中

检查 Host 是否创建成功、`callPageUrl` 是否正确、通话页是否监听 `em-callkit:view` 并发送 `ready`。

### Vapor 找不到视频组件

必须使用显式 `.uvue` 导入，不依赖 easycom 猜测；不要引用 `utssdk/app-android/index.vue` 或 `utssdk/app-ios/index.vue`。

### 群成员收不到邀请

检查成员是否在实际 `participantIds` 中、是否在线以及 WebSocket 是否被后台挂起。不要把群呼邀请当作可靠离线消息。
