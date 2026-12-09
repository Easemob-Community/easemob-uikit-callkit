# useMediaDevices

响应式管理浏览器摄像头与麦克风设备列表，自动监听 `navigator.mediaDevices` 的 `devicechange` 热插拔事件并提供设备切换方法。

## 导入与签名

```ts
import { useMediaDevices } from '@easemob-community/callkit-vue3-v5'

const {
  cameras,
  microphones,
  selectedCameraId,
  selectedMicrophoneId,
  refresh,
  selectCamera,
  selectMicrophone,
} = useMediaDevices()
```

## 返回值

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `cameras` | `Ref<MediaDeviceOption[]>` | 当前可用视频输入设备列表 |
| `microphones` | `Ref<MediaDeviceOption[]>` | 当前可用音频输入设备列表 |
| `selectedCameraId` | `Ref<string>` | 当前选中的摄像头 `deviceId` |
| `selectedMicrophoneId` | `Ref<string>` | 当前选中的麦克风 `deviceId` |
| `refresh` | `() => Promise<void>` | 手动重新枚举浏览器音视频设备 |
| `selectCamera` | `(deviceId: string) => Promise<void>` | 切换活动摄像头 |
| `selectMicrophone` | `(deviceId: string) => Promise<void>` | 切换活动麦克风 |

## 使用边界

受浏览器 WebRTC 隐私规范约束，在用户首次授予摄像头或麦克风权限前，`enumerateDevices` 返回的硬件 `label` 可能为空字符串；获得授权或进入通话后会自动刷新为真实设备名称。
