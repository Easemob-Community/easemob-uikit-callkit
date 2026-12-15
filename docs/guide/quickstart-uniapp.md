# 传统 uni-app 接入（em-callkit-app）

如果你的工程使用传统 uni-app、Vue 3 和 `.nvue` 页面，可以在 Android 或 iOS App 中接入 `em-callkit-app`。下面演示如何导入插件、注册通话页并发起第一通电话。

## 环境要求

- HBuilderX `4.0.0` 及以上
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
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
```

```bash [pnpm]
pnpm add "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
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

2. 创建 `pages/call/call.nvue`（纯 JS），直接拷贝插件内置模板 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/templates/call.nvue`（完整代码见 [连接复用与事件桥](./advanced#nvue-通话页完整模板)）。

## 初始化与发起通话

已经在当前账号下登录环信 IM 时，按[复用现有 IM 连接](./advanced#复用宿主已有-chatclient)接入。下面的独立接入示例从初始化和登录开始。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app'

const host = await createCallKitHost({
  appKey: 'your_org#your_app',
  userId: 'user001',
  token: 'YOUR_EASEMOB_USER_TOKEN',
  nickname: '当前用户',
  callPageUrl: '/pages/call/call',
  onEvent: event => console.log('[CallKit]', event.type),
})

// 1v1 视频通话
await host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1,
})

// 群视频通话
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: ['user002', 'user003'],
  callType: CALL_TYPE.VIDEO_MULTI,
})

// 登出前销毁实例
await host.dispose()
```

若宿主聊天模块已自行初始化并登录了 `ChatClient`，请改用 `createUniappAppCallKit` 模式复用连接，详见 [连接复用与事件桥](./advanced#复用宿主已有-chatclient)。

> [!IMPORTANT]
> 接入后请按 [原生权限与自定义基座](./native-adaptation) 核对 `manifest.json` 的 `app-plus` 权限声明，并在 HBuilderX **重新制作自定义调试基座**后上真机运行。

## 下一步

- 查看 [连接复用与事件桥](./advanced) 理解 `.vue` ↔ `.nvue` 跨上下文事件桥与已有 IM 连接复用
- 浏览 [EmCallStage 通话舞台](../components/em-call-stage) 与 [`createCallKitHost`](../api/host/create-callkit-host)
- 阅读 [原生权限与自定义基座](./native-adaptation) 完成权限配置与真机排错
