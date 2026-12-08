---
title: uni-app (App) 快速开始
description: 在传统 uni-app（Vue 3 + .nvue）Android / iOS 工程中接入 em-callkit-app 音视频通话插件。
---

# uni-app (App) 快速开始

`em-callkit-app` 是面向 **传统 uni-app（Android / iOS 原生 App，Vue 3 + `.nvue`）** 项目的环信音视频通话插件，基于环信 IM SDK（`easemob-websdk@^5.0.0`）与 `em-agora-rtc-uts` 构建。

> [!TIP] 正在使用 `.uvue` / Vapor 的 uni-app x 工程？
> 如果你的工程是 **uni-app x**（页面后缀为 `.uvue`），请勿安装本插件，改为使用专用的 **[`em-callkit-app-x`（uni-app x 快速开始）](/callkit/uniapp-x/quickstart)**。

## 平台与环境要求

| 项目 | 要求 |
|---|---|
| **HBuilderX** | `4.0.0` 及以上 |
| **Vue 版本** | Vue 3（`"vueVersion": "3"`） |
| **Android / iOS** | Android API 21（5.0）及以上 / iOS 16 及以上 |
| **通话页面类型** | `.nvue` 原生渲染页面（普通 `.vue` WebView 页面无法承载声网原生视频视图） |
| **运行方式** | **必须制作 HBuilderX 自定义调试基座** 或构建正式安装包 |
| **插件市场地址** | [em-callkit-app（DCloud 插件市场 id=31217）](https://ext.dcloud.net.cn/plugin?id=31217) |

> [!WARNING] 平台边界说明
> 本插件仅支持 **Android / iOS 原生 App**，不支持 H5、微信小程序、HarmonyOS NEXT 或 Vue 2。

## 第 1 步：从插件市场导入 `em-callkit-app`

1. 打开 DCloud 插件市场页面 [em-callkit-app](https://ext.dcloud.net.cn/plugin?id=31217)，点击 **「下载插件并导入 HBuilderX」** 选择目标宿主工程。
2. HBuilderX 会根据插件的 `uni_modules.dependencies` 自动拉取配套的 UTS 原生声网插件 `em-agora-rtc-uts`。
3. 核对工程 `uni_modules/` 目录结构（确保**没有**混装 `-x` 版的 `em-agora-rtc-uts-x`）：

```text
uni_modules/
├── em-callkit-app
└── em-agora-rtc-uts
```

## 第 2 步：在宿主根目录安装 npm 依赖

插件分两类依赖：`uni_modules` 插件由 HBuilderX 管理，而 npm 包（`easemob-websdk` 与 `@easemob-community/callkit-core-v5`）不在 HBuilderX 自动安装范围内，必须在宿主根目录手动安装（若无 `package.json` 请先 `npm init -y`）：

::: code-group

```bash [npm]
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
```

```bash [pnpm]
pnpm add "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
```

:::

> [!NOTE] 为什么 `easemob-websdk` 必须装在宿主根目录？
> 运行时 `createCallKitHost` 与你自己的聊天业务都会直接引用宿主的 `easemob-websdk`，由宿主统一锁定同一份 `5.x` 实例，可避免多实例打包冲突。

## 第 3 步：创建并注册 `.nvue` 通话页

1. 在宿主 `pages.json` 中注册通话页面路由 `/pages/call/call`：

```json
{
  "pages": [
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
  ]
}
```

2. 创建 `pages/call/call.nvue`（**注意后缀必须是 `.nvue`，且 `<script>` 使用纯 JavaScript**）。完整标准代码请直接复制 **[.nvue 通话页与通信](/callkit/uniapp-app/call-page)**（或复制 `uni_modules/em-callkit-app/skills/em-callkit-app-integration/templates/call.nvue`）。

## 第 4 步：初始化 Host 并发起通话

- **新工程或尚未初始化环信 IM**：使用下方 `createCallKitHost` 一键完成登录、状态机挂载与来电自动跳转。
- **已有环信 `ChatClient` 登录实例的工程**：请走模式 B 复用现有连接，详见 **[宿主接入与 IM 复用](/callkit/uniapp-app/host-modes)**。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app'

// 1. 初始化并登录（SDK 5 使用 Token 登录）
const host = await createCallKitHost({
  appKey: 'your_org#your_app',
  userId: 'user001',
  token: 'YOUR_EASEMOB_USER_TOKEN',
  nickname: '张三',
  callPageUrl: '/pages/call/call',
  onEvent: (event) => {
    console.log('[CallKit]', event.type)
  },
})

// 2. 发起一对一视频通话（语音传 CALL_TYPE.AUDIO_1V1）
await host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1,
})

// 3. 发起群视频通话（推荐显式传入勾选的群成员 userId 数组）
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: ['user002', 'user003'],
  callType: CALL_TYPE.VIDEO_MULTI,
})

// 4. 退出登录或切换账号前，先销毁实例
await host.dispose()
```

## 第 5 步：配置权限并制作自定义调试基座

1. 检查宿主 `manifest.json` 的 `app-plus` 节点是否已勾选 `Camera` / `Microphone` 模块并配置 Android 权限与 iOS 摄像头/麦克风隐私描述（详见 [权限、自定义基座与排错](/callkit/uniapp-app/troubleshooting)）。
2. 在 HBuilderX 执行 **运行 → 运行到手机或模拟器 → 制作自定义调试基座**。
3. 卸载手机上的旧基座后，以新自定义基座运行到真机测试单聊与群聊通话。
