# 原生权限与自定义基座

`em-callkit-app-x` 与 `em-callkit-app` 依赖 UTS 原生声网模块（`em-agora-rtc-uts-x` / `em-agora-rtc-uts`）。本文整理 Android / iOS 权限声明、HBuilderX 自定义调试基座制作流程、原生视频视图约束与高频问题排查。

## 原生权限配置

### uni-app x 工程（`AndroidManifest.xml` & `Info.plist`）

检查宿主根目录 `AndroidManifest.xml`，确保包含音视频采集与蓝牙音频路由权限：

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
</manifest>
```

检查 `Info.plist` 确保包含摄像头与麦克风隐私用途说明（缺失会导致 iOS 真机采集直接崩溃或提审被拒）：

```xml
<key>NSCameraUsageDescription</key>
<string>视频通话需要使用摄像头</string>
<key>NSMicrophoneUsageDescription</key>
<string>语音/视频通话需要使用麦克风</string>
```

### 传统 uni-app 工程（`manifest.json`）

在宿主 `manifest.json` 的 `app-plus` 节点中勾选 `Camera`、`Microphone` 模块并配置双端权限：

```json
{
  "app-plus": {
    "nvueStyleCompiler": "uni-app",
    "modules": {
      "Camera": {},
      "Microphone": {}
    },
    "distribute": {
      "android": {
        "permissions": [
          "<uses-permission android:name=\"android.permission.INTERNET\"/>",
          "<uses-permission android:name=\"android.permission.ACCESS_NETWORK_STATE\"/>",
          "<uses-permission android:name=\"android.permission.ACCESS_WIFI_STATE\"/>",
          "<uses-permission android:name=\"android.permission.CAMERA\"/>",
          "<uses-permission android:name=\"android.permission.RECORD_AUDIO\"/>",
          "<uses-permission android:name=\"android.permission.MODIFY_AUDIO_SETTINGS\"/>",
          "<uses-permission android:name=\"android.permission.WAKE_LOCK\"/>",
          "<uses-permission android:name=\"android.permission.BLUETOOTH\" android:maxSdkVersion=\"30\"/>",
          "<uses-permission android:name=\"android.permission.BLUETOOTH_CONNECT\"/>"
        ]
      },
      "ios": {
        "privacyDescription": {
          "NSCameraUsageDescription": "视频通话需要使用摄像头",
          "NSMicrophoneUsageDescription": "语音/视频通话需要使用麦克风"
        }
      }
    }
  }
}
```

## 制作 HBuilderX 自定义调试基座

HBuilderX 标准调试基座不包含 Agora 原生库，直接运行会报 `Agora RTC 4.x not found`。每次**首次安装**、**升级 RTC 插件**或**修改原生权限**后，请按顺序执行：

1. 在 HBuilderX 菜单点击 **运行 → 运行到手机或模拟器 → 制作自定义调试基座**。
2. 打包完成后，**先卸载测试机上的旧基座 App**。
3. 勾选「使用自定义基座运行」重新安装到真机，并在首次通话时授予麦克风与摄像头运行时权限。

## 原生视频视图硬性约束

内置 `<em-call-stage>` 已自动遵守以下规则；若业务基于 `<em-call-video-view>` 自建 UI，请逐条核对：

1. **单一 `uid=0` 绑定**：本地预览固定使用 `uid=0`，**同一时刻全应用只能有一个原生视频视图绑定 `uid=0`**。
2. **先解绑再销毁**：挂断或离开通话页时，必须先将视频视图解绑（`active=false`），再销毁 `RtcCallSession` 或引擎。
3. **显式组件路径导入**：在 `.uvue` / `.nvue` 中显式 `import` 插件内的组件文件，不依赖 easycom 扫描，也不直接引用 `utssdk/app-*` 内部文件。
4. **同层层级**：原生视频图层可能高于普通 DOM，悬浮按钮不要仅依赖 CSS `z-index` 叠压。

## 常见问题排查

| 现象 / 报错 | 原因 | 解决方式 |
| --- | --- | --- |
| `Cannot find module 'easemob-websdk'` | HBuilderX 导入插件时不会自动安装 npm 包 | 在宿主根目录执行 `npm i "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"` |
| `Agora RTC 4.x not found` 或白屏 | 使用了标准基座、旧基座未卸载或混装了两套 RTC 插件 | 确认 `uni_modules/` 仅保留匹配的一套 RTC 插件，重打并重装自定义基座 |
| 通话页一直显示「正在准备通话…」 | 宿主未挂载 `attachCallStageHost`，或页面漏发 `ready` | 使用 [连接复用与事件桥](./advanced) 中的完整通话页模板 |
| 本地预览黑屏或触发 `bind-error` | 页面同时存在两个 `uid=0` 视图，或系统相机权限被拒 | 移除外层多余视频组件，并在系统设置中开启摄像头权限 |
| `.nvue` 中读取宿主 `host` 单例为 `null` | `.nvue` 与 `.vue` 处于隔离的 JS 上下文 | 统一通过 `em-callkit:view` / `em-callkit:action` 事件桥通信 |
