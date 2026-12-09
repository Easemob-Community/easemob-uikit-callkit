# useCallKitCore

读取 Web 端底层运行环境与媒体诊断信息（无采集设备告警、浏览器自动播放拦截状态、网络在线状态等），并提供手动恢复远端音频播放入口。

## 导入与签名

```ts
import { useCallKitCore } from '@easemob-community/callkit-vue3-v5'

const coreContext = useCallKitCore()
```

## 常用成员

| 成员 | 说明 |
| --- | --- |
| `mediaInputStatus` | 本地麦克风 / 摄像头采集可用性与无输入告警状态 |
| `autoplayBlocked` | 远端音频是否被浏览器自动播放策略拦截（为 `true` 时需一次用户手势恢复） |
| `resumeAutoplay()` | 在用户点击手势回调中调用，恢复被浏览器拦截的远端音频轨播放 |
| `networkOnline` | 浏览器当前网络连接状态 |
| `error` | 最近一次核心或媒体层异常对象 |

## 使用边界

仅用于高级状态诊断或自绘通话窗口顶部的异常提示横幅；内置 `EasemobChatSingleCall` 与 `EasemobChatGroupCall` 已默认渲染「恢复声音」横幅，常规业务无需手动调用 `resumeAutoplay()`。
