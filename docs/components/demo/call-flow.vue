<script setup lang="ts">
import { ref } from 'vue'

const phase = ref<'ringing' | 'connected' | 'ended'>('ringing')
const action = ref('收到邀请 · incomingCall')
function answer() {
  phase.value = 'connected'
  action.value = '接听 · kit.accept()'
}
function finish() {
  action.value = phase.value === 'ringing' ? '拒绝 · kit.reject()' : '挂断 · kit.hangup()'
  phase.value = 'ended'
}
function reset() {
  phase.value = 'ringing'
  action.value = '收到邀请 · incomingCall'
}
</script>

<template>
  <section class="call-preview" aria-label="模拟视频来电">
    <div class="avatar" aria-hidden="true">林</div>
    <div aria-live="polite">
      <strong>林晓</strong>
      <div>{{ phase === 'ringing' ? '邀请你视频通话' : phase === 'connected' ? '视频通话中' : '通话已结束' }}</div>
      <small>{{ action }}</small>
    </div>
    <div class="actions">
      <button v-if="phase === 'ended'" @click="reset">再次模拟来电</button>
      <template v-else>
        <button class="stop" @click="finish">{{ phase === 'ringing' ? '拒绝' : '挂断' }}</button>
        <button v-if="phase === 'ringing'" @click="answer">接听</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.call-preview, .actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.call-preview { padding: 20px; border-radius: 16px; background: var(--vp-c-bg-soft); color: var(--vp-c-text-1); }
.avatar { display: grid; place-items: center; width: 48px; height: 48px; background: #dbeafe; color: #1e40af; border-radius: 50%; }
small { color: var(--vp-c-text-2); font-family: var(--vp-font-family-mono); }
.actions { margin-left: auto; }
button { border-radius: 22px; padding: 8px 18px; color: white; background: #08765a; }
.stop { background: #be3045; }
button:hover { filter: brightness(1.1); }
</style>
