# uni-app x 接入（em-callkit-app-x）

如果工程使用 uni-app x 和 `.uvue` 页面，可以在 Android 或 iOS App 中使用 `em-callkit-app-x`。标准模式和 Vapor 蒸汽模式均可接入。

## 环境要求

- HBuilderX / uni-app x `5.34` 或兼容的更新版本
- Android `API 21`（Android 5.0）及以上 / iOS `16` 及以上
- 页面形态：`.uvue`（Vue 3 组合式 API）
- 运行基座：**HBuilderX 自定义调试基座** 或正式安装包

::: info 平台与插件边界
- `em-callkit-app-x` 仅支持 **Android / iOS 原生 App**，不支持 H5、小程序、HarmonyOS NEXT 或传统 `.nvue` 页面（传统 `.nvue` 项目请改用 [传统 uni-app 接入](./quickstart-uniapp)）。
- 同一工程中只能保留一套 RTC 原生插件，切勿将 `em-agora-rtc-uts-x` 与传统 `em-agora-rtc-uts` 混装。
:::

## 安装插件与依赖

CallKit 1.1.2 需使用 `em-agora-rtc-uts-x` 1.1.3 或更高版本，首次接入或从 1.0.x 升级时请重新制作自定义基座。从 1.1.0 或 1.1.1 升级无需重做基座。

### 1. 导入 `uni_modules` 插件

从 DCloud 插件市场打开 [em-callkit-app-x（id=31215）](https://ext.dcloud.net.cn/plugin?id=31215)，点击「下载插件并导入 HBuilderX」。HBuilderX 会按 `uni_modules.dependencies` 自动拉取匹配的原生声网插件 `em-agora-rtc-uts-x`：

```text
uni_modules/
├── em-callkit-app-x
└── em-agora-rtc-uts-x
```

### 2. 安装宿主 npm 依赖

HBuilderX 不会自动安装 npm 依赖，需在宿主项目根目录执行（若无 `package.json` 请先 `npm init -y`）：

::: code-group

```bash [npm]
npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

```bash [pnpm]
pnpm add "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.2.1"
```

:::

若工程启用了蒸汽模式（Vapor），请保持 `manifest.json` 中的 `uni-app-x` 编译项：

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

## 注册 `.uvue` 通话页

1. 在宿主 `pages.json` 中注册 `/pages/call/call` 路由：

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

2. 创建 `pages/call/call.uvue`，显式导入 `EmCallStage` 并接入 `em-callkit:view` / `em-callkit:action` JSON 事件桥。**建议直接拷贝插件包内置的标准模板** `uni_modules/em-callkit-app-x/skills/em-callkit-app-x-integration/templates/call.uvue`（完整代码见 [连接复用与事件桥](./advanced#uvue-通话页完整模板-uni-app-x)）。

## 初始化与发起通话

先确定应用是否已经登录环信 IM。独立接入时由 `createCallKitHost` 初始化并登录。有聊天模块时，使用现有 ChatClient，具体见下面两种方式。

### 方式一：createCallKitHost（推荐独立接入）

适用于尚未在别处初始化环信 IM 连接的工程，一个函数串联「IM 初始化 → Token 登录 → 状态机装配 → 通话页事件中继 → 来电自动跳转」：

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { createCallKitHost } from '@/uni_modules/em-callkit-app-x/index'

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

### 方式二：复用已有 ChatClient（与 uniApp UIKit 共存）

若宿主已通过 [uniApp UIKit](/uniapp/guide/quickstart) 或自研聊天模块登录了 `ChatClient`，请使用 `createUniappAppCallKit` + `attachCallWindow` 复用同一连接，**严禁重复调用 `createCallKitHost` 登录同一账号**。完整接入代码见 [连接复用与事件桥](./advanced#复用宿主已有-chatclient)。

> [!IMPORTANT]
> HBuilderX 标准基座不含 Agora 原生模块。完成代码接入并按 [原生权限与自定义基座](./native-adaptation) 配置 `AndroidManifest.xml` 与 `Info.plist` 后，**必须重新制作自定义调试基座**再运行到真机。

## 可选功能

默认来电打开全屏通话页。需要在当前页接听或通话中切回聊天时，按[前台来电栏与通话小窗](./call-window)配置业务页浮层。升级旧工程时请同步替换通话页模板，保留群聊邀请、入房失败和收起窗口的处理逻辑。

## 下一步

- 查看 [连接复用与事件桥](./advanced) 获取 `call.uvue` 完整模板与 `ChatClient` 复用封装
- 阅读 [EmCallStage 通话舞台](../components/em-call-stage) 了解舞台主题与群聊网格配置
- 核对 [原生权限与自定义基座](./native-adaptation) 排查基座与 `uid=0` 原生视图约束
