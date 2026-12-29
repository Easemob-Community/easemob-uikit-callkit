# CallKit UniApp 与 UniApp X 双端插件工程

本目录既是传统 UniApp App 的可运行示例，也是 `em-callkit-app` 与 `em-callkit-app-x` 的**唯一长期维护源**。工程基于环信 `easemob-websdk 5.x`、`@easemob-community/callkit-core-v5` 和 Agora RTC 4.x，提供一对一/群语音视频通话所需的 IM 适配、Core 桥接、通话状态、原生视频组件和默认通话 UI。

## 通话语言验证

示例在 `common/callkit.ts` 启用 `language: 'system'`。登录后可调用 `getCallKit()?.setLanguage('en')`，另可传 `zh-CN`、`zh-TW` 或 `system`。在通话页、来电悬浮栏、邀请面板和小窗检查文案及计时。示例登录页和业务弹窗由应用自行管理。

## 通话主题验证

示例默认使用深色。调用 `getCallKit()?.setThemeMode('light')` 或 `getCallKit()?.setThemeMode('dark')` 切换来电悬浮栏、小窗和邀请面板的外观。确认全屏通话保持深色，切换系统外观时插件配色不变。

## 1. 插件与项目选择

| 项目类型 | CallKit 插件 | 自动关联的 RTC 插件 | UI 文件 | 验证工程 |
|---|---|---|---|---|
| 传统 UniApp App、Vue 3、nvue | `em-callkit-app` | `em-agora-rtc-uts` | `.nvue` + mixin | 当前目录 |
| UniApp x 蒸汽模式 Vapor | `em-callkit-app-x` | `em-agora-rtc-uts-x` | `.uvue` + composable | `../callkit-uniappX-app` |

`uni_modules.dependencies` 不能根据项目类型动态选择依赖，因此两个 CallKit 插件使用不同的市场 ID，并各自固定一个 RTC 依赖。**不要在同一个 App 中同时安装两个 RTC 插件**，否则可能重复打包 Agora 原生依赖。

## 2. 能力范围

已提供：

- 环信 SDK 5 登录、IM 连接适配、断连和重连事件。
- 一对一语音、视频通话。
- 群语音、群视频通话及指定成员邀请。
- 主叫本地预览、被叫振铃、接听/拒接/取消/挂断。
- 麦克风静音、摄像头开关、扬声器、摄像头切换。
- 本地与远端原生视频渲染、群视频网格。
- 通话页自动导航、昵称头像缓存、通话事件回调。
- RTC 入房等待、超时处理、引擎所有权和会话状态机。

当前不提供：

- H5、小程序、鸿蒙 NEXT 支持。
- 后台通话保活、Android 后台服务、iOS CallKit/PushKit。
- 应用被杀后的系统来电唤醒。
- RTC Token 自动续期。
- 按用户或按轨道动态订阅/退订。
- Vue 2、Web 端通话 UI。

## 3. 环境与依赖

### 开发环境

- Node.js 与 pnpm。
- HBuilderX 4.31 或更新版本用于传统 UniApp；UniApp X 验证要求 HBuilderX / uni-app x 5.34 或兼容的更新版本（需开启 Vapor 蒸汽模式）。
- Android 5.0（API 21）及以上。
- iOS 16 及以上。
- 两台真实设备或可互通的两个账号，用于完整主被叫回归。

### 插件依赖

传统验证工程当前使用：

- `em-callkit-app` 1.0.8。
- `em-agora-rtc-uts` 1.1.2。
- `easemob-websdk` 5.x。
- `@easemob-community/callkit-core-v5` 0.2.1。

宿主业务工程需要在根目录安装两个 npm 依赖（HBuilderX 只自动安装 uni_modules 依赖，不会安装 npm 包）：

```bash
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

`uni_modules.dependencies` 只处理 uni_modules 插件。标准 HBuilderX 基座不包含 Agora 原生模块，必须制作自定义基座或正式安装包。

## 4. 目录结构

```text
callkit-uniapp-app/
├── common/callkit.ts                 # 示例宿主单例、登录与断连提示
├── pages/index/                      # 单聊和群聊入口示例
├── pages/call/call.nvue              # 传统 UniApp 通话页桥接示例
├── uni_modules/em-callkit-app/       # 唯一维护源
│   ├── components/                   # nvue 与 uvue 两套 UI 源文件
│   ├── composables/useCallUi.ts      # UniApp X UI 会话入口
│   ├── mixins/call-ui.js             # 传统 UniApp UI 会话入口
│   ├── src/                          # 共享 IM、Core、Host、UI Bridge
│   ├── skills/                       # 两端内置 AI 快速接入 Skill 与代码模板
│   ├── static/                       # 铃声和图标
│   ├── README.md                     # 传统插件用户说明
│   ├── README.x.md                   # UniApp X 插件用户说明源
│   └── package.json                  # 传统插件发布清单
├── scripts/build-dual-plugins.mjs    # 白名单双端组包与 X 工程同步
├── scripts/sync-rtc-release.mjs      # RTC GitHub Release 检查与更新
├── scripts/plugin-manifests/         # 独立 X 发布清单
├── release/em-callkit-app/           # 传统插件发布产物
└── release/em-callkit-app-x/         # UniApp X 插件发布产物
```

`.nvue` 与 mixin 只进入传统包；`.uvue` 与 composable 只进入 X 包。共享 `src/**` 不依赖某一侧 RTC 插件，避免平台代码反向污染公共层。

## 5. 示例工程快速运行

1. 在仓库根目录安装依赖。

```bash
pnpm install
```

2. 确认 `uni_modules/em-agora-rtc-uts` 已存在。
3. 在示例登录页填写合法的 `appKey`、`userId` 和 SDK 5 token。
4. 使用 HBuilderX 制作包含 Agora RTC 的自定义调试基座。
5. 在 Android 或 iOS 真机运行，授予麦克风和摄像头权限。
6. 使用另一个账号登录第二台设备，验证主叫、被叫和挂断流程。

示例接入集中在 `common/callkit.ts`。业务工程也可以直接调用：

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app'

const host = await createCallKitHost({
  appKey: 'org#app',
  userId: 'user001',
  token: 'SDK5_TOKEN',
  nickname: '当前用户',
  callPageUrl: '/pages/call/call',
  onEvent: event => console.log('[CallKit]', event.type)
})

await host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1
})

// 退出登录时再执行 await host.dispose()
```

宿主必须自行注册 `pages/call/call`。传统工程可复制本项目的 `pages/call/call.nvue`，X 工程必须使用 X 示例中的 `.uvue` 页面，两者不能混用。

群聊推荐先展示成员选择器，再只邀请用户勾选的成员：

```ts
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: ['user002', 'user003'],
  callType: CALL_TYPE.VIDEO_MULTI
})
```

`participantIds` 可省略，省略后会拉取并邀请全部群成员（排除自己）；业务上需要精确邀请时应显式传入选中成员。

### 前台来电栏、通话小窗与追加邀请

使用 `createCallKitHost` 返回的 Host 时，只有省略 `participantIds` 才会邀请全群。显式传入空数组会报错。直接调用 Core 时必须提供非空成员列表。成员查询按游标翻页，每页请求 200 人。若游标重复、缺失或读取 100 页后仍有下一页，查询失败，避免用残缺名单发送邀请。

发送追加邀请时关闭面板不会取消请求。重新打开仍能看到发送状态，失败后可以重试。

[Demo 宿主](./common/callkit.ts) 已启用 `incomingCallMode: 'banner'` 和 `miniWindow.enabled`。直接使用插件时默认全屏，按需开启这两项。接入细节见 [插件说明](./uni_modules/em-callkit-app/README.md) 和 [集成 Skill](./uni_modules/em-callkit-app/skills/em-callkit-app-integration/SKILL.md)。

在 `pages.json` 的业务页 `style.app-plus.subNVues` 注册 `pages/call/overlay`。`pages/index/index.vue` 调用 `registerCallSurface`，在 `onShow`、`onHide`、`onUnload` 分别调用 `show`、`hide`、`dispose`。每个业务页和 TabBar 页使用独立子窗，注册 ID、模板 ID 和配置 ID 必须一致。

使用 `createCallKitHost` 或复用已有客户端的 `attachCallWindow`。启用小窗时，`miniWindow.createSession` 提供会话工厂，宿主管理入房、退房和媒体开关。收起与恢复只切换页面和画布。自定义导航要保留 `ckPage`，当前页没有浮层时回退到全屏。

群语音和群视频入房后共用右上角人数与人像加号按钮。人数统计自己和已入房的远端成员。点击整个按钮可跨页多选、重邀未接听成员，列表排除本人及已接听或已入房成员。追加邀请沿用原 `callId`、频道和媒体类型，使用 `inviteMoreParticipants`，不要重新发起群呼。

若接听后只有计时没有画面，先区分信令接通与 RTC 入房。查看 `callError` 的 `payload.type` 和 `payload.context.phase`。`prefetch` 失败时保留振铃，Core 会在入房前补取。`join` 阶段的 `rtcTokenFetchFailed` 或 `rtcUidMissing` 由宿主提示并挂断匹配的通话。通过 `logger` 查看 `[RTC] credential expiry` 的 `raw`、`format` 和 `expireIn`，再核对 `joinChannelSuccess` 与 `remoteVideoStateChanged`。避免记录 Token 和完整事件载荷。

## 6. RTC Release 同步

传统示例使用 DCloud 插件市场的 `em-agora-rtc-uts` 1.1.2。GitHub Release 锁定文件仍记录 1.1.1，因此检查可能报告本地差异。在 GitHub 发布对应版本前，请勿强制覆盖，否则小窗恢复全屏时可能丢失通话事件。

RTC 远端包来自 `Easemob-Community/easemob-agora-UniApp-demo` 的 GitHub Releases。脚本按完整插件 ID 匹配标签，不会把传统插件误匹配成 X 插件。

```bash
# 检查两端远端最新版本、本地版本和本地修改
pnpm rtc:check

# 更新两个验证工程
pnpm rtc:update

# 仅更新一端
node scripts/sync-rtc-release.mjs --target uniapp
node scripts/sync-rtc-release.mjs --target uniappx

# 明确允许远端覆盖本地修改
node scripts/sync-rtc-release.mjs --target both --force
```

更新过程会验证 ZIP、插件 ID、版本，保留旧目录备份，并在两个验证工程根目录写入 `.rtc-release-lock.json`。如果文件树与锁定基线不一致，默认停止更新，避免覆盖尚未回写的本地修复。

RTC 属于原生依赖，更新后必须重新制作自定义基座；不能只重新编译前端页面后继续沿用旧基座。

## 7. 双端组包与同步

```bash
# 生成 release/em-callkit-app 和 release/em-callkit-app-x
pnpm build:plugins

# 生成发布包，并同步 X 包到 X 验证工程
node scripts/build-dual-plugins.mjs --sync-x
```

组包脚本执行以下约束：

- 使用白名单复制公开源码，不复制测试、缓存和 Demo 页面。
- 分别注入传统与 X 的 `package.json`。
- 分别复制 `README.md` 与 `README.x.md`，发布包内统一命名为小写 `readme.md`（符合 DCloud `uni_modules` 规范）。
- 校验公共 `index.ts`、`src`、`static` 完全一致。
- 校验传统包只依赖传统 RTC，X 包只依赖 X RTC。
- 校验 X 包不包含 `.nvue`、mixin 或传统 RTC 高级 API 路径。
- 拒绝 `.DS_Store`、`unpackage` 和本机绝对路径。

**只能发布 `release/` 下生成的插件目录，不要直接上传整个示例工程或手工维护的 X 验证目录。**

## 8. 静态检查与测试

```bash
pnpm typecheck
pnpm test
pnpm build:plugins

# X 验证工程
cd ../callkit-uniappX-app
pnpm typecheck
```

1.0.8 发布时，App 插件的 305 项自动化测试全部通过。原生音视频、悬浮栏和小窗仍需在真机上验证。

## 9. 发布前验收矩阵

### 窗口与邀请验收

- [ ] 用两个账号测试单聊语音和视频。前台来电可展开、接听或拒接，对方取消后浮层消失。
- [ ] 全屏收起后切换业务页，拖动并恢复小窗。声音连续，静音和摄像头状态一致，挂断后摄像头释放。
- [ ] 用第三个群成员分别验收群语音和群视频。确认右上角人数随入房变化，追加邀请沿用原频道和媒体类型，返回键只关闭选人面板。
- [ ] 模拟凭证预取失败后补取成功、补取仍失败两种情况。后者应提示并结束当前通话，计时停止，下一通可正常发起。

### 两端共同回归

- 一对一语音和视频：主叫、被叫、拒接、取消、接听、挂断、异常结束。
- 群语音和群视频：指定成员邀请、无人接听、部分成员加入、超时移除、主动离开。
- 主叫本地预览、接听后视图交接、远端画面和本地画面。
- 静音、摄像头开关、扬声器、摄像头切换。
- 断网恢复、IM 重连、RTC 断线、前后台切换。
- 连续多通通话、账号退出和账号切换。
- Android 与 iOS 的权限拒绝、权限恢复和 native 视图解绑。

### UniApp X 额外回归

- 标准模式和 Vapor 分别编译。
- Android 与 iOS 分别运行。
- 显式 `.uvue` 视频组件导入有效，不命中 `utssdk/app-*` 兼容组件。
- 本地 `uid=0` 显式绑定成功，且同一时刻没有第二个原生视图绑定 `uid=0`。
- 群视频小窗拖动、解绑和超时占位移除。

### 市场新装验收

分别创建空白传统 UniApp 与 UniApp X 工程，只导入对应 CallKit 市场插件：

1. 自动得到且只得到一个匹配的 RTC 插件。
2. 在项目根目录安装两个 npm 依赖。
3. 注册通话页并制作自定义基座。
4. 完成一对一和群通话核心流程。
5. 确认包内无示例页面、测试、缓存和其他项目路径。

## 10. 插件市场发布顺序

1. 先发布或确认匹配的 RTC 市场版本可用。
2. 更新 CallKit 版本号、changelog、仓库地址和兼容平台。
3. 执行组包、静态检查、真机矩阵和市场新装验收。
4. 将 `release/em-callkit-app` 发布到传统插件市场 ID。
5. 将 `release/em-callkit-app-x` 发布到独立 X 插件市场 ID。
6. 用市场实际下载包再执行一次空白工程新装验证。

两个 CallKit 插件独立维护版本和更新记录，不能用同一个市场 ID 覆盖另一端。本文及组包产物的生成不代表已经完成市场上传或真机发布验收。

## 11. 维护规则

- 所有共享逻辑和平台源文件优先在本目录修改。
- X 验证工程只消费生成后的 `em-callkit-app-x`，不要双向复制整棵插件目录。
- 不为了让 UI 通过编译而重新实现 RTC Session。
- 不改变 `createCallKitHost` 的公开契约来规避包名问题。
- 原生视频离开通话时先解绑视图，再销毁 Session 或 Engine。
- 传统端任何改动都需要回归 nvue；X 端任何改动都需要同时考虑标准模式和 Vapor。
