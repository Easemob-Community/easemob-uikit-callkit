# 更新日志

## 1.1.3 (2026-12-31)
- iOS 将 AgoraRtcKit 设为内部实现依赖，修复其他 UTS 插件引用 RTC 时出现的 AgoraRtcKit 模块找不到错误。下游插件无需重复声明 Agora Pod。
- 公共通话 API 保持不变。升级后请重新制作 iOS 自定义基座或重新打包。

## 1.1.2 (2026-12-29)
- 修复传统 uni-app 通话从小窗恢复全屏时，nvue 页面加载可能覆盖宿主 RTC 事件监听器的问题。仅调整 JS 层监听注册时机，原生代码未变。

## 1.1.1 (2026-12-15)
与 `em-agora-rtc-uts-x` 对齐版本号，加固原生层稳定性与平台声明。

- 加固 Android 与 iOS 原生 RTC 事件及权限回调，统一派发回主线程执行。
- 收拢 `package.json` 平台兼容矩阵为传统 `uni-app`（Vue 3 / nvue），避免在插件市场向 `uni-app x` 工程误推旧包，补齐仓库地址。

## 1.0.1 (2026-12-01)
- 插件显示名更新为“环信 Agora RTC（uni-app）”。
- 明确版本边界：支持 uni-app nvue 与 uni-app x VDOM 模式，不支持蒸汽模式。
- uni-app x 标准模式或蒸汽模式项目改用独立插件 `em-agora-rtc-uts-x`，不要与本插件同时安装。
- 保持插件 ID `em-agora-rtc-uts` 和既有模块导入路径不变，便于现有用户升级。
## 1.0.0 (2026-11-26)
首个发布版本。

- 支持 Android/iOS 单频道音视频通话，原生 SDK 为 Agora RTC 4.5.2
- 提供 Promise 风格 JS Facade、无头通话控制器 `RtcCallSession` 与 TypeScript 声明
- 支持本地预览、远端视频渲染、摄像头切换、麦克风静音、扬声器/听筒切换、预览暂停与恢复
- 提供本地诊断日志 `easemob-rtc.log`（应用私有目录，不会自动上传）
- 默认通话 UI、图标与铃音由独立插件 `em-callkit-app` 提供
- 新增 uni-app x 适配：标准模式 `agora-video-view` 组件（`.uvue` + `native-view`）、UTS 入口直连，最低 HBuilderX 4.31
- Android 视频渲染默认改用 `TextureView`：uni-app x 页面的原生渲染层不为 `SurfaceView` 挖洞，画面会被窗口层遮住导致黑屏；需要时仍可显式传 `renderType="surface"`
- 插件内置 `utssdk/app-android/AndroidManifest.xml`，自动声明摄像头/麦克风等 RTC 必需权限
