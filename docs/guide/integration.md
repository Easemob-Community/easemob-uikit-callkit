# 选择接入方式

先确定通话界面运行在哪个平台，再确认谁负责登录环信 IM。主叫和被叫都要完成初始化，来电时才能显示接听入口。

## 按项目选择组件或插件

| 项目 | 通话界面 | RTC 依赖 |
| --- | --- | --- |
| [Vue 3 Web](./quickstart) | 在应用根部挂载 Provider、来电通知和通话窗口 | `agora-rtc-sdk-ng` |
| [uni-app x](./quickstart-uniapp-x) | 在 `.uvue` 页挂载 EmCallStage | `em-agora-rtc-uts-x` |
| [传统 uni-app（Vue 3）](./quickstart-uniapp) | 在 `.nvue` 页挂载 EmCallStage | `em-agora-rtc-uts` |

App 插件支持 Android 和 iOS 原生应用。每个工程只安装对应的一套 RTC 插件，导入后按[原生权限与自定义基座](./native-adaptation)重新打包。H5、小程序和鸿蒙 NEXT 不适用这两套插件。

## 谁负责登录

| 当前项目 | Web | App |
| --- | --- | --- |
| 还没有 IM 连接 | [初始化 ChatClient](./quickstart#初始化与登录-im)，登录成功后挂载 Provider | 用 [createCallKitHost](../api/host/create-callkit-host) 登录并管理通话页 |
| 已有 IM SDK 5.x 连接 | 把已登录且注册了 ChatManager 的客户端传给 [Provider](../components/provider) | 用 [createUniappAppCallKit 和 attachCallWindow](./advanced#复用宿主已有-chatclient) 接入已有连接 |

如果已使用单群聊 UIKit，先确认使用的是 Web SDK 5.x 适配器。传入底层 `ChatClient`，不要传入 UIKit 的 Store 或适配器对象。

将来电监听放在登录后持续存在的组件或服务中。离开聊天页时保留监听，退出账号时先清理通话资源，再由创建连接的一方登出。使用独立 App Host 时，`host.dispose()` 已包含登出操作。

## 双端联调

1. 准备同一个环信应用下的两个账号和各自的用户 Token，确认应用可以获取 RTC 入会凭证。
2. 在两台设备上分别登录 A 和 B。Web 端使用 HTTPS 或 localhost，App 端使用包含 RTC 插件的自定义基座。测试时保持应用在前台，App 插件不提供进程被杀后的来电唤醒。
3. A 呼叫 B，B 先拒绝，确认双方都能回到空闲状态。再由 B 回拨，A 接听，允许麦克风和摄像头访问。
4. 检查双方能否听到声音、看到对方画面。挂断后再次拨打，确认来电只显示一次。测试群呼时，再准备一个同群账号并[指定邀请成员](./calling#群组多人通话与追加邀请)。

## 常见问题

| 现象 | 先检查什么 |
| --- | --- |
| 能聊天，收不到来电 | 两端是否使用同一 AppKey、不同用户 ID？Web 是否注册 ChatManager 并挂载 [InvitationNotification](../components/invitation-notification)？ |
| Web 有画面但听不到声音 | 检查对方是否静音。浏览器拦截自动播放时，点击窗口中的「恢复声音」。 |
| App 能收到邀请，通话页没打开 | 先确认是否启用了[来电栏](./call-window)。检查 `pages.json` 和 `callPageUrl`，通过 [onNavigationFailed](../api/host/create-callkit-host) 记录跳转失败原因。 |
| App 已打开通话页但没有画面 | 检查[原生模块与权限](./native-adaptation)，再对照[事件桥模板](./advanced)检查页面是否收到视图数据。 |
| Web 群呼中无法追加邀请 | 检查 [GroupCall](../components/group-call) 的 `members` 是否包含未入会成员。被叫接听后也要加载成员列表。 |
