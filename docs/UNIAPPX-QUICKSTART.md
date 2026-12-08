---
title: uni-app x (App) 快速开始
description: 在 uni-app x（标准模式与 Vapor 蒸汽模式）Android / iOS 工程中接入 em-callkit-app-x 音视频通话插件。
---

# uni-app x (App) 快速开始

`em-callkit-app-x` 是面向 **uni-app x（Android / iOS 原生 App）** 的环信音视频通话插件，采用 `.uvue` 页面组件、TypeScript Composable 与 `em-agora-rtc-uts-x` 原生模块，同时支持 **uni-app x 标准模式** 与 **蒸汽模式（Vapor）**。

## 平台与版本要求

| 项目 | 要求 |
|---|---|
| **HBuilderX / uni-app x** | `5.34` 或兼容的更新版本 |
| **Android** | API 21（Android 5.0）及以上 |
| **iOS** | iOS 16 及以上 |
| **页面与组件** | `.uvue`（Vue 3 组合式 API） |
| **运行方式** | **必须制作 HBuilderX 自定义调试基座** 或构建正式安装包 |
| **插件市场地址** | [em-callkit-app-x（DCloud 插件市场 id=31215）](https://ext.dcloud.net.cn/plugin?id=31215) |

> [!WARNING] 平台边界说明
> - 本插件仅支持 **Android / iOS 原生 App**，不支持 H5、小程序、HarmonyOS NEXT、Vue 2 或传统 `.nvue` 工程（传统 `.nvue` 工程请改用 [`em-callkit-app`](/callkit/uniapp-app/quickstart)）。
> - HBuilderX 标准调试基座不包含 Agora 原生模块，安装或升级 RTC 插件后**必须重新制作自定义调试基座**。

## 第 1 步：导入 `uni_modules` 插件

1. 打开 DCloud 插件市场页面 [em-callkit-app-x](https://ext.dcloud.net.cn/plugin?id=31215)，点击 **「下载插件并导入 HBuilderX」** 选择你的宿主工程。
2. HBuilderX 会根据 `uni_modules.dependencies` 自动拉取配套的原生音视频插件 `em-agora-rtc-uts-x`。
3. 检查工程 `uni_modules/` 目录，确保结构如下（且**没有**混装传统非 `-x` 的 `em-agora-rtc-uts`）：

```text
uni_modules/
├── em-callkit-app-x
└── em-agora-rtc-uts-x
```

## 第 2 步：在宿主根目录安装 npm 依赖

HBuilderX 只会自动下载 `uni_modules` 插件，**不会自动安装 npm 包**。请在宿主项目根目录执行以下命令（若根目录尚无 `package.json`，先执行 `npm init -y`）：

::: code-group

```bash [npm]
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
```

```bash [pnpm]
pnpm add "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"
```

:::

> [!IMPORTANT] 单一 SDK 实例约束
> 如果你的工程已经安装了 `easemob-websdk`（例如已接入 [uniApp UIKit](/uniapp/guide/quickstart)），请确认根项目中只有一份 `5.x` 版本的 `easemob-websdk`，不要在子目录重复安装，确保业务聊天与音视频共用同一 SDK。

### 蒸汽模式（Vapor）工程配置核对

若你的工程启用了 `uni-app x` 蒸汽模式，请保持 `manifest.json` 中的以下配置：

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

## 第 3 步：注册 `.uvue` 通话页

插件提供通话舞台组件 `<em-call-stage>`，不自动替宿主注册路由。

1. 在宿主 `pages.json` 中注册通话页面路径 `/pages/call/call`：

```json
{
  "pages": [
    {
      "path": "pages/call/call",
      "style": {
        "navigationBarTitleText": "通话",
        "navigationStyle": "custom",
        "disableScroll": true
      }
    }
  ]
}
```

2. 创建 `pages/call/call.uvue`。**请直接复制完整的通话页模板**（包含 `em-callkit:view` 与 `em-callkit:action` 事件桥，切勿只写一个空的组件标签），完整代码见 **[通话页与事件桥](/callkit/uniapp-x/call-page)**（或直接拷贝 `uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/templates/call.uvue`）。

## 第 4 步：初始化 Host 并发起通话

- **如果宿主尚未接入环信 IM**：推荐使用 `createCallKitHost` 一行代码完成 IM 登录、状态机挂载与来电自动跳转（如下方示例）。
- **如果宿主已经登录了 `ChatClient`（例如已集成 `uniApp UIKit`）**：请使用模式 B 复用现有连接，详见 **[宿主接入与 IM 复用](/callkit/uniapp-x/host-modes)**。

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app-x'

// 1. 登录并启动 CallKit Host（建议封装在全局 service 单例中）
const host = await createCallKitHost({
  appKey: 'your_org#your_app',
  userId: 'user001',
  token: 'YOUR_EASEMOB_USER_TOKEN',
  nickname: '张三',
  callPageUrl: '/pages/call/call',
  onImConnectionChange: (event) => {
    console.log('[IM 连接状态]', event.state, event.reason)
  },
  onEvent: (event) => {
    console.log('[CallKit 事件]', event.type, event.payload)
  },
})

// 2. 发起一对一视频通话（语音使用 CALL_TYPE.AUDIO_1V1）
await host.inviteCall({
  calleeUserId: 'user002',
  callType: CALL_TYPE.VIDEO_1V1,
})

// 3. 发起群视频通话（推荐显式传入勾选的成员 ID 列表）
await host.inviteGroupCall({
  groupId: 'group_001',
  participantIds: ['user002', 'user003'],
  callType: CALL_TYPE.VIDEO_MULTI,
})

// 4. 退出登录或切换账号前，务必先销毁旧实例
await host.dispose()
```

## 第 5 步：配置原生权限并制作自定义基座

1. 确认工程根目录已声明摄像头、麦克风与蓝牙音频路由权限（`AndroidManifest.xml` 与 `Info.plist`，完整配置见 [API、原生约束与排错](/callkit/uniapp-x/api-native#原生权限与自定义基座)）。
2. 在 HBuilderX 菜单中选择 **运行 → 运行到手机或模拟器 → 制作自定义调试基座**。
3. 基座打包完成后，先卸载测试机上的旧基座，再选择 **使用自定义基座运行** 到两台真机（或一端 App + 一端 Web）互拨验证。
