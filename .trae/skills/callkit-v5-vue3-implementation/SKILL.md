---
name: callkit-v5-vue3-implementation
description: 指导基于 callkit-core-v5 实现 Vue 3 Web CallKit。用于创建或改造 callkit-v5-vue3、设计信令与 RTC 分层、迁移 UI、验证和发版。不用于修改信令协议或实现 UniApp 原生 RTC。
---

# CallKit V5 Vue3 实施

以高级架构师和高级前端工程师标准实施 `packages/callkit-v5-vue3`。目标产物为 `@easemob-community/callkit-vue3-v5`，运行环境为 Vue 3 Web、`easemob-websdk` 5.x 和 `agora-rtc-sdk-ng`。

## 1. 任务边界

### 必须完成

- 复用 `@easemob-community/callkit-core-v5` 的信令、状态机、超时、媒体回滚和 RTC 指令分发。
- 复用 UniApp App 包中的 SDK 5 IM 适配逻辑，不重新发明信令标准化流程。
- 新增 Web RTC 实现，并提供 Vue 3 状态桥、组合式 API、Provider 和通话 UI。
- 保持单聊与群聊状态领域隔离，支持账号切换、资源释放和重复操作防护。
- 每阶段提供可手动验证的结果，不以编译通过代替通话验证。

### 禁止事项

- 不为支持 Web 而修改 `callkit-core-v5` 的框架无关边界，不在 core 引入 Vue、DOM、Agora 或 UniApp 依赖。
- 不修改信令协议、`CALL_STATUS` / `CALL_TYPE` 枚举值或既有包的外部兼容接口。
- 不复制 SDK 4 的信令路由、消息构造、状态机或重复计时器到新包。
- 不让 UI 直接修改 core 内部状态，不让 store 持有 Agora Client 作为响应式对象。
- 不在同一通话中同时让 core adapter 和 UI 独立执行 join、leave、publish。
- 不一次性完成全部阶段；发现 core 缺口时先给出证据并征得用户确认，再修改 core。
- 未经用户确认不执行 `git push`，不擅自提交 commit。

## 2. 开始前的代码事实核查

先读取当前代码，再制定本阶段文件清单。历史方案只能作为线索，不能替代源码。

权威参考：

1. `packages/callkit-core-v5/src/index.ts`：确认真实导出的 API 和事件类型。
2. `packages/callkit-core-v5/src/core/CallKitCore.types.ts`：确认 `EasemobConnection`、`CallKitCoreConfig`、`RtcReport`。
3. `packages/callkit-core-v5/src/core/CallKitCore.ts`：确认公开 API、事件生成点和 adapter 自动调用行为。
4. `packages/callkit-core-v5/src/rtc/RtcAdapter.ts`：以此接口为 RTC 实现契约。
5. `packages/callkit-uniapp-app/uni_modules/em-callkit-app/src/core-adapter.ts`：参考 factory、账号切换和释放顺序。
6. 同目录 `im/SDK5IMConnectionAdapter.ts`：复用 SDK 5 消息归一化、发送和 RTC token/UID 映射。
7. `packages/callkit-vue3/src/composables/useCallKitCore.ts`：参考 Vue 事件桥和单聊媒体状态，不复制 SDK 4 的补偿性 RTC 逻辑。
8. `packages/callkit-vue3/src/services/RtcService.ts`：迁移 Agora Web 能力、串行化和媒体监控经验。
9. `packages/callkit-vue3/src/components/` 与 `modules/groupCall/`：迁移 UI 时保持组件外部 props/emits 稳定。
10. `skills/callkit-release.md`：只在进入发版阶段时读取并遵循。

开始前明确记录：当前 core 版本、Web SDK 版本、Agora SDK 版本、包管理器、workspace 解析方式、测试入口和当前阶段验收场景。

## 3. 固定架构

保持以下单向依赖，不允许反向或跨层旁路：

```text
Vue UI 组件
    ↓ 只调用组合式 API、读取领域状态
composables + 领域 store
    ↓ 装配 core、投影事件、调用公开控制 API
platform/factory
    ├── platform/im  → EasemobConnection + createMessage
    └── platform/rtc → RtcAdapter + Agora Web 原子操作
             ↓
    @easemob-community/callkit-core-v5
             ↓
    easemob-websdk 5.x / agora-rtc-sdk-ng
```

职责规则：

- `platform/im` 只处理 SDK 5 与 core 的连接契约差异，不依赖 Vue、Pinia、DOM。
- `platform/rtc` 是唯一直接操作 Agora Web SDK 的位置；core 通过 `RtcAdapter` 驱动它。
- store 只保存可序列化通话投影、用户资料和 UI 状态；MediaStreamTrack、Agora Client 等对象留在非响应式服务层。
- composables 负责组装、事件分发和 API 包装，不重新实现信令状态机。
- 单聊媒体状态以 core 为事实源；群聊本地媒体由群聊域管理，远端参与者状态由 core 事件与 RTC 上报共同投影。
- UI 只渲染状态并触发用户意图，不直接订阅 IM 消息。

## 4. 目标目录

按以下结构创建；阶段未到的文件不要提前生成空壳：

```text
packages/callkit-v5-vue3/
├── package.json
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── index.ts
    ├── types.ts
    ├── platform/
    │   ├── im/SDK5IMConnectionAdapter.ts
    │   ├── rtc/WebRtcService.ts
    │   ├── rtc/WebRtcAdapter.ts
    │   ├── rtc/types.ts
    │   └── factory.ts
    ├── store/
    │   ├── chatClient.ts
    │   ├── globalCall.ts
    │   ├── singleCall.ts
    │   └── groupCall.ts
    ├── composables/
    │   ├── useCallKitCore.ts
    │   ├── useCallKit.ts
    │   ├── useCallKitEvents.ts
    │   ├── useRtcService.ts
    │   ├── useParticipants.ts
    │   └── useDraggable.ts
    ├── components/
    │   ├── EasemobChatCallKitProvider.vue
    │   ├── singleCall/
    │   ├── multiCall/
    │   ├── InvitationNotification.vue
    │   └── EasemobChatMiniWindow.vue
    ├── modules/groupCall/
    ├── services/UserProfileService.ts
    └── utils/
```

不要迁移这些 SDK 4 模块：`SignalRouter`、`SignalSender`、`MessageBuilder`、状态机、`utils/imSdkAdapter.ts`、信令版 `CallService`、独立 `callTimer`。仅当当前 core 源码证明能力缺失时才重新评估。

## 5. Factory 与生命周期

在 `platform/factory.ts` 提供唯一装配入口，顺序如下：

1. 校验已登录的 SDK 5 ChatClient，并确认 `chatManager.createTextMessage` 存在。
2. 创建 SDK 5 IM adapter。
3. 创建非响应式 `WebRtcService`。
4. 创建 `WebRtcAdapter`，注入 callType 解析、UID 到 userId 解析、日志和 RTC 上报回调。
5. 创建 `CallKitCore`，传入 `imClient: imAdapter.connection`、`createMessage`、`rtcAdapter`、`userProfile`、`inviteTimeout`、`logger` 和事件回调。
6. 将 adapter 的 RTC 上报接到 `core.reportRtcEvent()`，避免 core 初始化时序形成空引用。
7. 返回稳定实例以及 `updateClient()`、`dispose()`。

账号切换必须先清理旧 client 的事件 handler，再更新 adapter 和 core；作废旧 appId 缓存及在途请求，防止旧账号请求回写。使用 epoch/generation 守卫，不只依赖 Promise 完成顺序。

销毁顺序固定为：停止 UI 订阅和媒体监控，释放 RTC，销毁 core，清理资料 provider 和全局单例。`dispose()` 必须幂等，销毁后的更新调用应明确拒绝或安全忽略。

Provider 只持有 factory 实例并响应 `chatClient` 变化。不要在组件模板或 store 中创建第二个 core。

## 6. IM 适配规则

复用 SDK 5 adapter 时保留以下行为：

- 将统一 `onMessage` 拆为 core 的 `onTextMessage` / `onCmdMessage`。
- 文本邀请只认 `ext.action === 'invite'`，CMD 通话信令只认 `rtcCall`。
- 保留 `ts`、push 扩展时间、SDK timestamp 的归一化与过期判断。
- 使用 `chatManager.createTextMessage/createCmdMessage` 和 `sendMessage`。
- 对在线信令透传 `deliverOnlineOnly`，避免离线补投迟到信令。
- 使用 `getRTCTokenInfo` 归一化为 core 的 token 返回结构。
- 使用 `getUserIdsWithRTCUids` 建立数字 UID 到 userId 的映射。
- `updateClient` 先移除旧 handler，再切换 client 引用。

不得为了通过类型检查而删除上述守卫，也不得把 adapter 改成直接依赖 Vue 的 composable。

## 7. Core 事件桥

在 `useCallKitCore` 建立唯一 core 事件入口，完成后写领域 store，再向业务事件总线广播。按事件类型显式处理：

- 来电与单聊：`incomingCall`、`singleCallInvited/Started/Accepted/Connected/Ended/Timeout/Refused/Busy/Canceled`。
- 通用状态：`statusChanged`、`callDurationUpdated`、`callError`。
- 群聊：`groupCallInit`、`groupCall*`、`participantJoined/Left/StateChanged`。
- 本地媒体：`localAudioChanged`、`localVideoChanged`。
- RTC 日志与诊断：`shouldJoinRtc`、`shouldLeaveRtc`、`shouldPublishTracks`、`rtcReport`。

关键约束：

- core 配置 `rtcAdapter` 后，join/leave/publish/setEnabled 由 core 自动执行。Vue 层不得再次执行这些 RTC 指令。
- 不保留 SDK 4 的 `cleanupResources()` 手动 leave 补偿；资源清理由 core 的 leave 指令和 adapter 幂等清理完成。
- 不建立每秒全量 `syncState` 轮询。初始化读取一次快照，之后由事件驱动；确需兜底轮询时必须证明存在事件缺口。
- `callAccepted/singleCallAccepted` 的 `calleeInfo` 与 `incomingCall` 的 `callerInfo` 写入 `userInfoMap`。
- `callDurationUpdated` 是通话计时的唯一来源，结束后无条件清零。
- `callError` 保留 core 的错误类型和上下文，不吞错、不把失败伪装成成功。

对外事件 API 使用模块级单例订阅，组件卸载只解绑自身 handler，避免重复记录通话历史和内存泄漏。

## 8. Web RTC 服务

`WebRtcService` 只做 Agora Web 原子能力和事件订阅，不读写 Pinia，不决定通话生命周期。

### 客户端与轨道

- 默认与现有跨端实现保持一致，使用 `mode: 'live'`、`codec: 'h264'` 和 broadcaster 角色；变更前必须验证跨端互通。
- 将单聊和群聊的视频编码基线集中定义，显式设置分辨率、帧率和码率，不依赖 SDK 默认值。默认基线为 1280×720、20fps、1500–2500kbps，可配置但两域不得出现无意的不同默认值。
- 音频、视频轨道的创建、发布、启停、关闭和重建由服务串行执行。
- 同一媒体类型的 toggle/switch 使用队列，禁止连点产生并发建轨。
- 开启路径先更新内部目标状态，再创建轨道；创建失败要恢复状态并抛错。
- 死轨重建前先 close 并清空引用；缓存命中时仍要核对轨道真实状态。
- `leaveChannel` 幂等且串行化，最终复位本地轨道、发布状态和监听资源。

### 远端与本地媒体

- 提供本地/远端 track 的非响应式读取与 DOM attach/play 能力，不把 track 放进 store。
- 处理 `user-joined/left/published/unpublished`、音量指示、网络质量和连接状态。
- 自动订阅策略只设一个所有者。群聊若由 adapter 手动订阅，就关闭服务自动订阅；否则不要重复订阅。
- 远端音频播放遵循浏览器 autoplay 限制，提供失败反馈和用户手势后的恢复入口。
- 视频编码与订阅失败要保留 Agora 原始错误信息，并转成可诊断日志。

### 媒体监控与设备

- 迁移设备枚举和输入监控：连续多次无输入再上报，避免安静或静止画面误报。
- 监控设置 generation，join 成功后启动，leave/destroy 停止，旧 generation 的异步结果不得回写。
- `switchCamera/switchMicrophone` 使用对应 track 的 `setDevice`；Web 不伪造移动端听筒/扬声器切换能力。

## 9. Web RTC Adapter

严格实现 core 的 `RtcAdapter`：

- `joinChannel`：校验 channel/token/uid/appId，执行 join，并完成必要的本地预览准备；不要在未确定发布所有权时擅自 publish。
- `publishLocalTracks`：按 core 给出的 `trackTypes` 建轨并发布，重复调用必须幂等。
- `unpublishLocalTracks`：只处理指定类型，保留其余轨道状态。
- `leaveChannel`：完整释放频道、本地轨道、订阅和监控；重复调用安全。
- `setAudioEnabled/setVideoEnabled`：执行后回读真实状态，与目标不一致时抛错，让 core 回滚状态机。
- `subscribeRemoteUser/unsubscribeRemoteUser`：使用 core 约定参数，并处理 UID 映射和远端尚未发布的情况。
- 可选设备切换只暴露 Web 真正支持的能力。

实现通话 generation/epoch。快速挂断、重呼或账号切换后，旧异步操作必须抛出名称为 `CallKitRtcCancelledError` 的取消错误，core 会将其视为正常控制流。其他错误必须真实抛出，不得统一吞掉。

Agora 远端事件通过 `RtcReport` 回写 core。需要时先通过 IM adapter 将数字 UID 解析为 userId，避免群聊参与者键在 UID 与 userId 之间漂移。

## 10. 状态与公开 API

### 单聊

- `singleCall` store 保存 core 快照的 Vue 投影：状态、callId、channel、callType、双方 ID、媒体开关、时长和错误。
- 单聊摄像头/麦克风开关统一走 `core.toggleAudio()/toggleVideo()`。
- UI、`useRtcService` 或其他公共 API 不得绕过 core 直调 WebRtcService 的单聊 toggle。
- adapter 失败后的 core 回滚事件必须更新 UI，不能只记录日志。

### 群聊

- `groupCall` store 是 core `GroupCallSession` 与 RTC 媒体状态的投影，不再自行推断邀请/接听/离开生命周期。
- 本地媒体开关由群聊域管理，并调用 adapter/service；如 core 需要同步，使用明确的 RTC 上报，不伪造单聊状态机事件。
- 参与者以 userId 为稳定键；UID 仅用于 RTC 映射。
- 成员延迟移除必须可取消，执行前复核 callId、participant state 和当前通话代际。
- 静音图标、视频占位和 speaking 状态必须来自真实事件，不使用固定默认值掩盖链路断开。

### 对外组合式 API

`useCallKit` 至少覆盖：发起单聊、接听/拒绝/忙线、挂断/取消、发起群聊、追加成员、媒体开关、用户资料设置和状态查询。

保持 API 薄封装：参数校验、用户资料 enrichment、调用 core、错误日志。不要在 API 层再维护一份通话状态机。

## 11. UI 迁移

### 单聊

- 迁移 Provider、SingleCall、CallStream、CallWaiting、Controls、InfoBar、MiniWindow 和 InvitationNotification。
- 保持现有组件外部 props/emits；内部数据来源切换到新 store 和 composables。
- 本地/远端视频通过 track 播放进 `<video>`，处理组件卸载、track 替换和重复 attach。
- 摄像头关闭时显示用户资料占位；媒体输入异常显示明确提示。
- 小窗与全屏共享同一状态，不创建第二套订阅或计时器。

### 群聊

- 迁移 GroupCallShell、VideoGrid、MainVideoLayout、ParticipantTile 和成员选择组件。
- 删除 SDK 4 `RtcMediaBridge` 中与 core 重复的参与者生命周期推断，仅保留确属 Web 渲染所需的 track 绑定。
- 成员追加、离开、静音、说话中和本地预览都要经过统一领域状态。
- 不在每个 tile 中独立订阅 core 或 Agora Client；由上层统一分发。

所有监听使用稳定函数引用，卸载时成对解绑。异步 UI 更新前检查组件和通话是否仍有效。

## 12. 分阶段执行与门禁

为每阶段建立 TODO，完成一个阶段立即更新状态。未经当前阶段验收，不进入下一阶段。

### P0 — Headless 信令骨架

完成包骨架、factory、IM adapter、core 装配和最小双账号测试入口。暂不迁移完整 UI。

验收：双账号互拨、接听、拒绝、取消、正常挂断、超时；事件顺序、callId、主被叫和结束原因正确；重复初始化和账号切换无旧消息串入。

### P1 — 单聊 RTC 与 UI

完成 WebRtcService、WebRtcAdapter、单聊 store、公开 API 和单聊组件。

验收：语音/视频双向通话，本地与远端画面，静音和摄像头开关，失败回滚，快速连点，快速挂断后重呼，取消/拒接/超时，小窗切换，资源无泄漏。

### P2 — 群聊

完成群聊投影、RTC 上报、邀请通知、网格和成员管理。

验收：至少三端入群，主叫取消，部分成员拒绝/超时，追加成员，成员主动离开，本地与远端静音，视频占位，最后一人离开后的自动结束。

### P3 — 完整体验

完成资料兜底、计时、铃声、设备切换、媒体输入监控、autoplay 恢复和错误提示。

验收：资料优先级为业务显式设置、invite callerInfo、answer calleeInfo、Provider 拉取、userId 占位；断网/重连、页面切后台、设备缺失或无输入有可诊断表现。

### P4 — 工程与发版

完成类型检查、构建、关键单测、测试工程接入和包产物验证。只有用户要求发版时才生成正式 tgz。

验收：core 既有测试不回归；新包 typecheck/build 通过；IM 归一化、事件投影、RTC 幂等与代际取消有针对性测试；source 与 tgz 模式均能识别真实版本。

## 13. 测试与验证标准

优先验证行为，不用 mock 的“成功”掩盖集成缺口。

- 单测：SDK 5 文本/CMD 归一化、时间戳和在线投递透传；事件到 store 的映射；publish/leave/toggle 幂等；旧 generation 取消；账号切换 handler 清理。
- 保留并运行 core 现有测试。修改 core 前先获得用户确认，并补充能复现缺口的测试。
- 运行新包及相关包的类型检查和构建，记录真实命令与结果。
- 手动测试至少使用两个独立账号；群聊使用三个账号或三个可靠端。
- 覆盖主叫/被叫双视角、单聊/群聊、音频/视频、正常/异常结束、离线补投和快速连续操作。
- 检查控制台无未处理 Promise、重复 join/publish、旧账号消息、已销毁组件更新和 Agora track 泄漏。
- 不声称未实际执行的浏览器或真机场景已经通过；明确区分已实现、已静态验证、已手动验证。

## 14. 工程与发版约束

- `callkit-core-v5` 通过 workspace 解析，避免测试时误用 registry 旧版本；沿用根目录 overrides 防漂移机制。
- Vue、环信 SDK、Agora SDK 的依赖类型和 external 策略要明确，不能把不需要的平台 SDK 打进产物。
- Pinia 只能有一个有效实例；延续仓库已验证的打包策略，避免内外 Pinia 符号不一致。
- Vue3 包版本常量与 core 版本常量分离，使用独立的 `__CALLKIT_VUE3_VERSION__`。
- source/tgz 测试服务使用固定端口和 `strictPort`，启动横幅显示 mode、coreVersion、vue3Version。
- tgz 实测包名、版本和依赖引用一致；不使用旧 tgz 验证新源码。
- 发版时遵循 `skills/callkit-release.md`，未经用户确认不推送远端。

## 15. 实施输出格式

每阶段开始输出：

1. 当前阶段与目标。
2. 已核实的 core/API 事实。
3. 本阶段新增和修改文件清单。
4. 数据流与 RTC 所有权说明。
5. 验收场景和暂不处理事项。

每阶段结束输出：

1. 实际改动和关键文件链接。
2. 已执行的类型检查、测试、构建结果。
3. 手动验证矩阵，逐项标注通过、失败或未验证。
4. 发现的问题及其所属层级。
5. 下一阶段入口条件；存在阻断问题时停止，不继续堆叠功能。

若用户只要求方案，不创建实现文件；若用户要求实施，则按 P0 → P4 顺序执行，不越过验收门禁。
