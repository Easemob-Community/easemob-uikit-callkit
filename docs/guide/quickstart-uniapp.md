# 传统 uni-app 接入（em-callkit-app）

如果你的工程使用传统 uni-app、Vue 3 和 `.nvue` 页面，可以在 Android 或 iOS App 中接入 `em-callkit-app`。下面演示如何导入插件、注册通话页并发起第一通电话。

## 环境要求

- 传统 uni-app 要求使用 HBuilderX `5.34` 及以上
- Vue 版本：Vue 3（`manifest.json` 中 `"vueVersion": "3"`）
- Android `API 21`（Android 5.0）及以上 / iOS `16` 及以上
- 通话页形态：`.nvue` 原生渲染页（纯 JavaScript Options API）
- 运行基座：**HBuilderX 自定义调试基座** 或正式安装包

::: info 平台与插件边界
- `em-callkit-app` 仅支持 **Android / iOS 原生 App**，不支持 H5、微信小程序、HarmonyOS NEXT 或 Vue 2。
- 若宿主是 `.uvue` 的 **uni-app x** 项目，请改用 [`em-callkit-app-x`](./quickstart-uniapp-x)。
:::

## 安装插件与依赖

### 1. 导入 `uni_modules` 插件

CallKit 1.1.2 需使用 `em-agora-rtc-uts` 1.1.3 或更高版本，首次接入或从 1.0.x 升级时请重新制作自定义基座。从 1.1.0 或 1.1.1 升级无需重做基座。

从 DCloud 插件市场打开 [em-callkit-app（id=31217）](https://ext.dcloud.net.cn/plugin?id=31217)，点击「下载插件并导入 HBuilderX」。HBuilderX 会自动关联下载原生声网插件 `em-agora-rtc-uts`：

```text
uni_modules/
├── em-callkit-app
└── em-agora-rtc-uts
```

### 2. 安装宿主 npm 依赖

在宿主项目根目录安装环信 IM SDK 与信令核心（HBuilderX 不会自动安装 npm 包）：

::: code-group

```bash [npm]
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

```bash [pnpm]
pnpm add "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

:::

## 注册 `.nvue` 通话页

传统 uni-app 中，声网原生视频视图必须运行在 `.nvue` 页面内，且 `.nvue` 与 `.vue` 处于**两个相互隔离的 JS 上下文**（模块单例不共享，且 `.nvue` 不支持 TypeScript `lang="ts"`）。

1. 在宿主 `pages.json` 中注册 `/pages/call/call`：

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

2. 创建 `pages/call/call.nvue`（纯 JS），直接拷贝插件内置模板 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/templates/call.nvue`（完整代码见 [连接复用与事件桥](./advanced#nvue-通话页完整模板-传统-uni-app)）。

## 初始化与发起通话

已经在当前账号下登录环信 IM 时，按[复用现有 IM 连接](./advanced#复用宿主已有-chatclient)接入。下面的独立接入示例从初始化和登录开始。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app/index'

// common/callkit.ts
let host: Awaited<ReturnType<typeof createCallKitHost>> | undefined

// 主叫和被叫分别在登录时调用一次
export async function connect(appKey: string, userId: string, token: string) {
  host = await createCallKitHost({
    appKey, userId, token,
    callPageUrl: '/pages/call/call',
    onEvent: event => console.log('[CallKit]', event.type),
  })
}

// 绑定到聊天页的视频通话按钮
export async function dial(calleeUserId: string) {
  if (!host) throw new Error('请先登录')
  await host.inviteCall({ calleeUserId, callType: CALL_TYPE.VIDEO_1V1 })
}

// 仅在退出或切换账号时调用
export async function disconnect() {
  await host?.dispose()
  host = undefined
}
```

在业务登录流程中等待 `connect(appKey, userId, token)` 完成，再允许拨号。两端保持前台，主叫点击按钮调用 `dial('user002')`（替换为被叫 ID），被叫应自动进入通话页。挂断后保留 Host，以便接收下一通来电。详见[双端联调](./integration#双端联调)与[群呼选人](./calling#app-端群聊成员选择与资料预热)。

若宿主聊天模块已自行初始化并登录了 `ChatClient`，请改用 `createUniappAppCallKit` 模式复用连接，详见 [连接复用与事件桥](./advanced#复用宿主已有-chatclient)。

> [!IMPORTANT]
> 接入后请按 [原生权限与自定义基座](./native-adaptation) 核对 `manifest.json` 的 `app-plus` 权限声明，并在 HBuilderX **重新制作自定义调试基座**后上真机运行。

## 可选功能

默认来电打开全屏通话页。需要在当前页接听或通话中切回聊天时，按[前台来电栏与通话小窗](./call-window)配置业务页浮层。升级旧工程时请同步替换通话页模板，保留群聊邀请、入房失败和收起窗口的处理逻辑。

## 下一步

- 查看 [连接复用与事件桥](./advanced) 理解 `.vue` ↔ `.nvue` 跨上下文事件桥与已有 IM 连接复用
- 浏览 [EmCallStage 通话舞台](../components/em-call-stage) 与 [`createCallKitHost`](../api/host/create-callkit-host)
- 阅读 [原生权限与自定义基座](./native-adaptation) 完成权限配置与真机排错
