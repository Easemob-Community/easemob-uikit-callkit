# Stores

Web 端（`@easemob-community/callkit-vue3-v5`）将通话状态拆分为三个职责单一的响应式 Store，供自定义顶栏通话状态条或扩展面板只读消费。

- [useSingleCallStore](/callkit/api/stores/use-single-call-store)：1v1 单聊会话状态、对端身份与格式化通话计时。
- [useGroupCallStore](/callkit/api/stores/use-group-call-store)：群聊多人会话信息、实时成员列表与格式化计时。
- [useGlobalCallStore](/callkit/api/stores/use-global-call-store)：全局用户/群组三级资料缓存与窗口最小化状态。
