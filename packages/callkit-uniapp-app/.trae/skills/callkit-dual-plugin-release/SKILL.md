---
name: callkit-dual-plugin-release
description: 设计并实施 em-callkit-app 与 em-callkit-app-x 的单源双发布，固定关联对应 RTC 插件。用于双端依赖、UniApp x 接入、插件拆包、同步与发布验收。不用于 RTC 原生能力开发或普通页面开发。
---

# CallKit 双插件单源发布

以高级前端工程师兼跨端架构师的方式工作。先确认边界、源码现状、影响清单和验收标准，再实施；用户只要求方案时不得修改业务代码或发布插件。

## 目标与最终形态

维护一份 CallKit 源码，发布两个 DCloud 插件：

| CallKit 插件 | 适用项目 | 固定 uni_modules 依赖 | UI 实现 |
| --- | --- | --- | --- |
| `em-callkit-app` | 传统 UniApp App | `em-agora-rtc-uts` | `.nvue` + `mixins/call-ui.js` |
| `em-callkit-app-x` | UniApp x 标准模式与 Vapor | `em-agora-rtc-uts-x` | `.uvue` + `composables/useCallUi.ts` |

用户选择 CallKit 市场插件后，由 HBuilderX 自动安装唯一、正确的 RTC 依赖。不要声称同一个 `uni_modules.dependencies` 数组能按项目类型条件下载。

## 已确认事实

- `uni_modules.dependencies` 是静态插件 ID 列表；`platforms`、Vapor 声明和源码条件编译都不能让它按 UniApp 或 UniApp x 选择依赖。
- 同时安装两个 RTC 插件可能重复打包 Agora 原生依赖，禁止作为兼容方案。
- 两个 RTC 插件的原生能力和高级会话功能已对齐，但高级 API 的物理入口不同，不能只做插件名全局替换。
- 传统 RTC 根模块的 `index.js` 提供 Promise Facade，`session.js` 提供 `RtcCallSession`。
- x RTC 根模块只提供低层原生 API；Promise Facade 位于 `rtc-facade`，`RtcCallSession` 位于 `rtc-call-session`。
- x 视频组件必须显式导入 `components/agora-video-view/agora-video-view.uvue`，不能依赖 easycom 猜测组件，也不能引用 `utssdk/app-*/index.vue`。
- 已验证工程中的旧 RTC 裁剪版本只能作为 UI 行为基线，不能据此认定新 `em-agora-rtc-uts-x` 已通过回归。

实施前重新读取源码，以上事实若变化，先更新结论，不照搬旧路径。

## 项目包路径与维护边界

- **UniApp 包**：[callkit-uniapp-app](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app)。插件主维护源位于 [uni_modules/em-callkit-app](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniapp-app/uni_modules/em-callkit-app)，用于传统 UniApp App、nvue 和 `em-agora-rtc-uts`。
- **UniApp X 蒸汽模式包**：[callkit-uniappX-app](file:///Users/xuefei/easemob/easemob-uikit-callkit/packages/callkit-uniappX-app)。用于生成、接入和验证 `em-callkit-app-x`、`uvue`、Vapor 与 `em-agora-rtc-uts-x`；项目 `manifest.json` 必须保持 `uni-app-x.vapor=true`。
- 传统 RTC 源码：[em-agora-rtc-uts](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/packages/em-agora-rtc-uts)。
- x RTC 源码：[em-agora-rtc-uts-x](file:///Users/xuefei/easemob/easemob-agora-UniApp-demo/packages/em-agora-rtc-uts-x)。

UniApp 包保存共享逻辑和两套平台入口。UniApp X 蒸汽模式包只消费生成后的 `em-callkit-app-x`，不作为第二份长期手工维护源。禁止混淆这两个包根目录，也禁止双向复制整棵插件目录。

## 核心架构决策

### 1. 平台文件分流，不在业务代码堆条件 import

- `.nvue` 和 `mixins/call-ui.js` 只导入传统 RTC。
- `.uvue` 和 `composables/useCallUi.ts` 只导入 x RTC。
- 共享 `src/**` 不导入任何具体 RTC 包；IM、Core、Host 和 UI Bridge 保持平台无关。
- 共享类型在 CallKit 内定义最小结构契约，避免共享声明文件固定引用某一侧 RTC 包。
- 不用运行时动态 import、模块存在性探测或 install hook 选择 RTC。

### 2. 发布白名单组包，不做源码字符串批量替换

发布脚本按白名单复制：

- 公共部分：`index.ts`、`src/**`、静态资源及公共类型。
- 传统包额外包含：`.nvue`、`mixins/**`。
- x 包额外包含：`.uvue`、`composables/**`。
- 每侧使用独立的发布 manifest 模板，生成正确的插件 ID、依赖、平台和 Vapor 声明。

发布产物写入独立 release 目录，再同步到验证工程。不得直接发布 Demo 中手工修改的插件目录，也不得把 `unpackage`、缓存、`.DS_Store` 或两个 RTC 插件打进 CallKit 包。

### 3. 保持 UI 与 RTC 的现有行为契约

本次不是重写通话状态机。复用 RTC 插件提供的：

- Promise 初始化和设备操作。
- Engine owner 隔离与操作串行化。
- `joinChannelAndWait`、15 秒入房超时和取消逻辑。
- `RtcCallSession` 状态机、多监听事件和错误分类。

保留 CallKit 的主叫预览、接听视图交接、串行入退房、断线恢复、铃声和 Core 信令桥。不得改变对外 Host API 来适配插件包名。

## x 端导入契约

### `composables/useCallUi.ts`

```ts
import { RtcCallSession } from '@/uni_modules/em-agora-rtc-uts-x/rtc-call-session'
import {
  CALL_STATE,
  RTC_CONNECTION_STATE,
  RTC_ERROR_CATEGORY,
  RTC_EVENT,
  RtcError,
  createNativeError,
  rtcLogger
} from '@/uni_modules/em-agora-rtc-uts-x/rtc-facade'
```

不要从 x RTC 根模块导入这些高级能力，也不要保留 `session.js` 或 `index.js` 路径。

### `.uvue` 页面和组件

- Facade 统一从 `@/uni_modules/em-agora-rtc-uts-x/rtc-facade` 导入。
- 视频组件统一显式导入 `@/uni_modules/em-agora-rtc-uts-x/components/agora-video-view/agora-video-view.uvue`。
- `em-call-stage.uvue` 的一对一和群通话组件使用相对路径，避免硬编码 CallKit 插件目录名。
- 通话舞台仍负责本地预览；一对一、群通话页继续复用现有 Session 和媒体控制逻辑。

### UTS 类型边界

功能对齐不代表声明文件逐字一致。重点检查：

- 可选值与 `null` 的差异，例如错误 `code`、`reason`、`cause`。
- 日志结构化参数在 x 侧要求 `UTSJSONObject`，不能直接传任意 `unknown`。
- `openPermissionSettings` 等次要方法的返回类型差异。
- `RtcError` 在 x 侧从 `rtc-facade` 获取，低层事件类型才从根模块获取。

优先修正调用方数据构造，不用大范围 `any` 或无依据断言掩盖类型错误。

## 原生视频不可回退项

1. 同一时刻只能有一个原生视图绑定 `uid=0`。
2. 本地预览必须显式 `bindVideo(0)`；远端 `uid > 0` 的自动绑定不能代替本地绑定。
3. 保留视图初始化期间的绑定重试；x 组件未就绪时可能返回 `-1`。
4. 挂断和切页时先解绑视图，再销毁 Session 或 Engine。
5. Android 显式使用 `texture`，不要依赖不同组件的默认值。
6. x 的 `bind-error` 按 `UTSJSONObject` 读取，不套用 nvue 的 `event.detail` 或 `Map` 兼容逻辑。
7. iOS 原生视图可能覆盖普通 nvue/uvue 元素，不通过盲目提高 CSS 层级解决遮挡。

## 插件 manifest 契约

### 传统包

- 目录、`name`、`id` 均为 `em-callkit-app`。
- 只声明 `em-agora-rtc-uts`。
- 只声明传统 UniApp App 支持，不因存在 `.uvue` 源文件就声称支持 Vapor。
- 保持现有 Vue3/nvue 行为与版本兼容策略。

### x 包

- 目录、`name`、`id` 均为 `em-callkit-app-x`。
- 只声明 `em-agora-rtc-uts-x`。
- 声明 HBuilderX 和 uni-app x 5.34 或已验证的更新版本。
- 只声明 UniApp x App 平台，并明确 Vapor 支持。
- Android 最低 21，iOS 最低 16；不虚构鸿蒙、小程序或 Web 支持。
- 独立维护市场版本号和更新记录。

## 实施顺序

### Phase 0 基线审计

1. 对两个 RTC 包重新核对高级 API、Session、组件和类型出口。
2. 对主维护源与 x 验证基线执行 `diff -rq`，区分已验证 UI 修复和过期 RTC 路径。
3. 全量搜索 RTC 引用、CallKit 自引用、宿主导入、测试读取路径和静态资源引用。
4. 记录传统端测试与 x 真机基线。

完成标准：有精确文件清单，无未解释的目录差异。

### Phase 1 清理共享边界

1. 将插件内部自引用改为相对路径。
2. 移除共享 `src/**` 对具体 RTC 包的运行时和类型依赖。
3. 保持 Host、Core adapter 和 UI Bridge 的公开契约不变。
4. 传统端测试先行，发现已有失败要单独登记，不能混入本次回归。

### Phase 2 接入 x RTC

1. 按本 Skill 的导入契约修改 `.uvue` 和 `useCallUi.ts`。
2. 在 x 验证工程中只保留 `em-agora-rtc-uts-x`，先移除旧 RTC，防止重复原生依赖。
3. 更新 Host 和通话页为 `@/uni_modules/em-callkit-app-x`。
4. 处理真实的 UTS 类型错误，不重写 Session 和 UI 状态机。

### Phase 3 双端组包

1. 用白名单生成传统包和 x 包，分别注入发布 manifest。
2. 对公共文件做一致性校验，对平台差异做允许列表校验。
3. 确认传统包不含 x RTC 引用，x 包不含传统 RTC、nvue 和 mixin 引用。
4. 发布脚本只服务维护者，不要求业务用户执行。

### Phase 4 验证与发布

1. 先验证源码包，再讨论市场上传；未获得明确授权不发布、不推送远端。
2. RTC x 的市场版本必须先于依赖它的 CallKit x 发布，保证新装用户能获取对齐版本。
3. 两个 CallKit 插件分别发布，不能用同一个市场 ID 覆盖另一端。

## 验收矩阵

### 静态与组包

- 传统项目 typecheck 和既有测试通过，nvue 无回归。
- x 包无 `em-agora-rtc-uts/index.js`、`session.js` 或旧组件引用。
- 传统包无 `em-agora-rtc-uts-x` 引用。
- 包内无绝对本机路径、Demo 页面、构建缓存和 `.DS_Store`。
- 两个包的公共文件逐字一致，预期差异只在白名单内。

### 真机行为

两端分别覆盖一对一、群通话、语音和视频：主叫、被叫、拒接、取消、接听、挂断、异常结束、重连、前后台、静音、扬声器、切摄像头、本地预览和远端画面。

x 端额外检查标准模式与 Vapor、Android 与 iOS、视图绑定错误日志、本地预览交接、群视频小窗拖动和超时移除。

### 市场新装

分别创建空白 UniApp 和 UniApp x 项目，只导入对应 CallKit 市场插件：

- UniApp 自动得到 `em-agora-rtc-uts`。
- UniApp x 自动得到 `em-agora-rtc-uts-x`。
- 任一项目都不存在两个 RTC 插件。
- 使用新依赖制作自定义基座后，核心通话流程可用。

## 禁止事项

- 不在一个 CallKit 包中声明两个 RTC 依赖。
- 不把 x 高级 Facade 当成根模块导出使用。
- 不为了少改 import 而重新实现 RTC Session。
- 不手工长期维护两份完整 CallKit 源码。
- 不让共享 `src` 反向依赖某个 UI 文件或某个 RTC 插件。
- 不修改 RTC 市场源码来绕过 CallKit 的包管理问题。
- 不在未回归传统端的情况下交付 x 端改动。

## 交付格式

方案阶段输出：架构决策、影响文件、实施阶段、风险、验收矩阵。

实施阶段每完成一个 Phase 输出：实际变更、静态验证、真机验证、剩余风险。文件引用使用 `file:///`，不得把“代码已生成”描述成“市场已发布”或“真机已验证”。
