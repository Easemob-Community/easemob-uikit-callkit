# 通话类型与枚举常量

业务代码发起外呼、判断通话阶段或设置日志级别时，应使用导出的常量枚举而非硬编码魔术数字。

## 常量一览

| 常量 | 导出包 | 用途 |
| --- | --- | --- |
| `CALL_TYPE` | `@easemob-community/callkit-core-v5` / `callkit-vue3-v5` | 区分 1v1 语音、1v1 视频、群组视频与群组语音 |
| `CALL_STATUS` | `@easemob-community/callkit-core-v5` / `callkit-vue3-v5` | 通话状态机阶段枚举 |
| `LogLevel` | `@easemob-community/callkit-vue3-v5` | 控制 UI 与 Core 日志输出等级 |

## `CALL_TYPE`

| 成员 | 数值 | 说明 |
| --- | --- | --- |
| `CALL_TYPE.AUDIO_1V1` | `0` | 一对一语音通话 |
| `CALL_TYPE.VIDEO_1V1` | `1` | 一对一视频通话 |
| `CALL_TYPE.VIDEO_MULTI` | `2` | 群组多人视频通话 |
| `CALL_TYPE.AUDIO_MULTI` | `3` | 群组多人语音通话 |

> 调用 `inviteGroupCall` 时必须传入 `CALL_TYPE.VIDEO_MULTI` 或 `CALL_TYPE.AUDIO_MULTI`，切勿误传单聊枚举值。

## `LogLevel`

| 成员 | 说明 |
| --- | --- |
| `LogLevel.ERROR` | 仅输出错误日志 |
| `LogLevel.WARN` | 输出错误与警告日志 |
| `LogLevel.INFO` | 生产环境推荐级别 |
| `LogLevel.DEBUG` | 开发联调级别 |
| `LogLevel.VERBOSE` | 输出完整信令收发与状态迁移明细 |

```ts
import { CALL_TYPE } from '@easemob-community/callkit-core-v5'
import { LogLevel } from '@easemob-community/callkit-vue3-v5'

const callType = CALL_TYPE.VIDEO_1V1
const level = LogLevel.INFO
```
