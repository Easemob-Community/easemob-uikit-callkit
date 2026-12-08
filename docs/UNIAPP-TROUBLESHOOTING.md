---
title: 权限、自定义基座与常见问题（uni-app）
description: 传统 uni-app App 的 manifest.json 原生模块与 Android/iOS 权限配置、自定义基座制作及高频问题排查。
---

# 权限、自定义基座与常见问题（uni-app）

## 1. 配置 `manifest.json` 原生模块与权限

打开宿主根目录的 `manifest.json`，确认 `app-plus` 节点已开启 `Camera` / `Microphone` 模块，并声明 Android 音视频/蓝牙路由权限以及 iOS 摄像头与麦克风隐私用途说明（缺失 iOS 隐私描述会导致真机采集直接崩溃或提审被拒）：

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

> [!NOTE] 运行时权限引导
> Android 与 iOS 首次发起或接听音视频通话时，系统会弹出麦克风与摄像头运行时授权弹窗。若用户点击拒绝，请引导用户前往系统应用设置恢复权限后再重新发起通话。

---

## 2. 制作与更新 HBuilderX 自定义调试基座

`em-agora-rtc-uts` 属于包含 Agora C++/ObjC/Kotlin 原生库的 UTS 插件，**HBuilderX 标准调试基座不包含该原生模块**：

1. 在 HBuilderX 顶部菜单选择 **运行 → 运行到手机或模拟器 → 制作自定义调试基座**。
2. 等待云端或本地打包生成自定义基座安装包。
3. **先卸载测试手机上旧的调试基座 App**，再勾选「使用自定义基座运行」重新安装运行。
4. 每次升级 `em-agora-rtc-uts` 版本或修改 `manifest.json` 权限后，**必须重新制作并重装自定义基座**（仅热更新前端页面不会刷新基座内的原生库）。

---

## 3. 生命周期与账号切换规范

- **避免重复创建实例**：重新登录或切换账号前，务必先执行 `await host.dispose()`（或模式 B 下的 `await callkit.dispose()`），确保旧账号缓存的 RTC App ID、用户资料与 IM 监听彻底清理后再建立新会话。
- **登出顺序**：主动退出账号时先调用 `await host.dispose()`，它会先移除 IM 断连监听再登出，避免主动登出被误触发为异常断连告警。
- **异常退场复位**：若宿主自定义路由导致通话页异常关闭而未能触发 `closed` 事件，可调用 `host.markCallPageClosed()` 复位导航锁，保证下一通来电仍能正常弹出通话页。

---

## 4. 常见问题排查

### 报错 `Cannot find module 'easemob-websdk'` 或 `@easemob-community/callkit-core-v5`

- **原因**：HBuilderX 从插件市场导入 `em-callkit-app` 时只下载 `uni_modules` 插件，不会自动安装 npm 依赖。
- **解决**：在宿主工程根目录终端执行 `npm install "easemob-websdk@^5" "@easemob-community/callkit-core-v5@^0.1.0"`。

### 报错 `Agora RTC 4.x not found`、预览黑屏或通话页白屏

- **原因**：当前运行在 HBuilderX 标准基座上，或更新 RTC 插件后未重打自定义基座，或 `uni_modules/` 下混装了两套 RTC 插件。
- **解决**：确认 `uni_modules/` 中只有 `em-agora-rtc-uts`，重新制作自定义调试基座并卸载手机旧基座后重装。

### 报错 `Failed to resolve component: agora-call-one-to-one` / `em-call-stage`

- **原因**：把通话页建成了普通 `.vue` 文件，或在 `call.nvue` 中未显式 `import EmCallStage from '@/uni_modules/em-callkit-app/components/em-call-stage/em-call-stage.nvue'`。
- **解决**：确保文件名为 `pages/call/call.nvue`，并按 [.nvue 通话页与通信](/callkit/uniapp-app/call-page) 显式导入注册组件。

### 在 `call.nvue` 中读取宿主导出的 `host` 单例永远为 `null`

- **原因**：`.nvue` 与 `.vue` 处于两个完全隔离的 JS 运行时上下文，模块变量不共享。
- **解决**：不要在 `call.nvue` 中直接 `import` 宿主业务实例，统一通过 `em-callkit:view` 和 `em-callkit:action` 事件桥通信。

### 群聊通话成员卡片标题显示数字 UID

- **说明**：在传统 `.nvue` 的 `agora-call-group` 网格卡片中，成员标题默认展示声网数字 UID；如需完全自定义成员昵称角标皮肤，可基于 `rtcOwnership: 'adapter'` + `<em-call-video-view>` 自建群通话布局。
