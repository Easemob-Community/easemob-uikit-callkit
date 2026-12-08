# 配置 API

CallKit 的全局行为由 Web 端 `EasemobChatCallKitProvider` 或移动端 `createCallKitHost` / `createUniappAppCallKit` 完成配置。

- [Provider Props 与 `CallKitV5InitConfig`](/callkit/components/provider#api)：Web 端超时、WebAudio 铃音、窗口拖拽、日志级别与资料 Provider 配置。
- [`createCallKitHost` 配置项](/callkit/api/host/create-callkit-host)：App 端一站式登录、默认通话页路径、自定义路由与断连回调配置。
- [`createUniappAppCallKit` 配置项](/callkit/api/host/create-uniapp-app-callkit)：App 端复用已有 `ChatClient`、`rtcOwnership` 引擎归属与同步资料解析配置。
- [主题与窗口定制](/callkit/guide/theme)：Web 窗口背景与 App `AgoraCallTheme` 舞台配色、群聊网格列数配置。
- [原生权限与自定义基座](/callkit/guide/native-adaptation)：`AndroidManifest.xml`、`Info.plist` 与 `manifest.json` 音视频权限声明。
