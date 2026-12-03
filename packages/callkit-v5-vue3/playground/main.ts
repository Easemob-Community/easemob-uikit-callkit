/**
 * Playground 入口。
 *
 * 只做两件事：创建 Vue 应用、挂载 PlaygroundApp。
 * SDK 5 登录、CallKit Provider、单聊/群聊 UI 与 RTC 都在 PlaygroundApp 内部完成。
 */
import { createApp } from 'vue'
import PlaygroundApp from './PlaygroundApp.vue'

// dist 模式下组件来自 ../dist/index.js，构建产物把样式抽到 style.css，
// 不会随 JS 自动注入；必须像真实 tgz 消费者一样显式引入，否则通话窗口无样式。
if (import.meta.env.MODE === 'dist') {
  await import('../dist/style.css')
}

createApp(PlaygroundApp).mount('#app')
