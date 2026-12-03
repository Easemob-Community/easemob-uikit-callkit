# 更新日志

## 1.1.0 (2026-12-01)
补齐 uni-app x 工程能力，同时保留原生低层 API 的兼容性。

- 新增 `rtc-facade.uts`：统一 `RtcError` 错误模型、多监听 `on/off`、Promise API、Engine 操作串行化与 owner 隔离。
- 新增 `joinChannelAndWait`：等待真实入房结果，处理鉴权失败、连接失败、15 秒超时、主动离开及销毁取消。
- 新增 `rtc-call-session.uts`：提供 `RtcCallSession` 状态机、代际取消、断线失败重试和设备操作。
- 新增 `rtc-logger.uts`：脱敏诊断日志写入 App 私有用户目录，单文件 2 MiB 截断，支持开关、flush 和清空。
- 新增 `rtc-facade.d.ts` 与 `rtc-call-session.d.ts` 类型声明；原生低层入口及现有 `agora-video-view` 用法保持不变。
- 不包含传统 uni-app 的 nvue 组件和默认通话 UI。

## 1.0.0 (2026-12-01)
首个独立 uni-app x 发布版本。

- 支持 uni-app x 标准模式与蒸汽模式（Vapor），要求 HBuilderX / uni-app x 5.34 或兼容的更新版本。
- 支持 Android/iOS 单频道音视频通话，原生 SDK 为 Agora RTC 4.5.2。
- 提供回调式 UTS API、TypeScript 声明，以及基于 `.uvue + native-view` 的标准模式 `agora-video-view` 组件。
- 支持本地预览、远端视频渲染、摄像头切换、麦克风静音、扬声器/听筒切换、预览暂停与恢复。
- 默认视频编码基线为 960×540、24 fps、Adaptive 方向和标准码率。
- Android 默认使用 `TextureView`，需要时可显式改用 `SurfaceView`。
- Android 内置 RTC 必需权限声明，运行时仍由业务调用权限申请 API。
- 不包含传统 uni-app nvue、Promise JS Facade、`RtcCallSession` 或本地诊断日志功能。
