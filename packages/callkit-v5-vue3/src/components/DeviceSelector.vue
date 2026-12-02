<template>
  <div ref="rootRef" class="device-selector">
    <button
      type="button"
      class="device-trigger"
      aria-haspopup="dialog"
      :aria-expanded="open"
      aria-label="音视频设备设置"
      title="设备设置"
      @click="toggle"
    >
      <svg class="device-trigger-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M12 15.5A3.5 3.5 0 1 0 12 8.5a3.5 3.5 0 0 0 0 7Z"
          stroke="currentColor"
          stroke-width="1.8"
        />
        <path
          d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.7 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.7a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.3 9c.16.63.7 1.1 1.35 1.13H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03Z"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <div v-if="open" class="device-panel" role="dialog" aria-label="音视频设备设置">
      <div class="device-section">
        <div class="device-section-title">摄像头</div>
        <p v-if="!props.showCamera" class="device-hint">当前为语音通话</p>
        <p v-else-if="!props.cameraEnabled" class="device-hint">开启摄像头后可切换</p>
        <p v-else-if="loading" class="device-hint">正在获取设备…</p>
        <p v-else-if="!cameras.length" class="device-hint">未检测到摄像头</p>
        <button
          v-for="camera in cameras"
          :key="camera.deviceId"
          type="button"
          role="menuitemradio"
          class="device-item"
          :class="{ 'is-active': camera.deviceId === currentCameraId }"
          :aria-checked="camera.deviceId === currentCameraId"
          :disabled="!props.showCamera || !props.cameraEnabled || busy"
          @click="onSelectCamera(camera.deviceId)"
        >
          <span class="device-check" aria-hidden="true">{{ camera.deviceId === currentCameraId ? '✓' : '' }}</span>
          <span class="device-label">{{ camera.label || '摄像头' }}</span>
        </button>
      </div>

      <div class="device-section">
        <div class="device-section-title">麦克风</div>
        <p v-if="loading" class="device-hint">正在获取设备…</p>
        <p v-else-if="!microphones.length" class="device-hint">未检测到麦克风</p>
        <button
          v-for="microphone in microphones"
          :key="microphone.deviceId"
          type="button"
          role="menuitemradio"
          class="device-item"
          :class="{ 'is-active': microphone.deviceId === currentMicrophoneId }"
          :aria-checked="microphone.deviceId === currentMicrophoneId"
          :disabled="busy"
          @click="onSelectMicrophone(microphone.deviceId)"
        >
          <span class="device-check" aria-hidden="true">{{ microphone.deviceId === currentMicrophoneId ? '✓' : '' }}</span>
          <span class="device-label">{{ microphone.label || '麦克风' }}</span>
        </button>
      </div>

      <div class="device-footer">
        <span v-if="error" class="device-error" role="status">{{ error }}</span>
        <button type="button" class="device-refresh" :disabled="loading" @click="refresh">刷新</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { useMediaDevices } from '../composables/useMediaDevices'

const props = withDefaults(
  defineProps<{
    /** 是否为视频通话（语音通话只展示麦克风） */
    showCamera?: boolean
    /** 摄像头是否已开启（未开启时禁止切换摄像头） */
    cameraEnabled?: boolean
  }>(),
  {
    showCamera: true,
    cameraEnabled: true,
  }
)

const {
  cameras,
  microphones,
  currentCameraId,
  currentMicrophoneId,
  loading,
  error,
  refresh,
  selectCamera,
  selectMicrophone,
  clearError,
} = useMediaDevices()

const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
const busy = ref(false)

function toggle(): void {
  open.value = !open.value
  if (open.value) {
    clearError()
    void refresh()
  }
}

function close(): void {
  open.value = false
}

async function onSelectCamera(deviceId: string): Promise<void> {
  busy.value = true
  try {
    await selectCamera(deviceId)
  } finally {
    busy.value = false
  }
}

async function onSelectMicrophone(deviceId: string): Promise<void> {
  busy.value = true
  try {
    await selectMicrophone(deviceId)
  } finally {
    busy.value = false
  }
}

function handleDocumentPointerDown(event: MouseEvent): void {
  if (!open.value) return
  if (rootRef.value && !rootRef.value.contains(event.target as Node)) {
    close()
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && open.value) {
    close()
  }
}

watch(open, (value) => {
  if (typeof document === 'undefined') return
  if (value) {
    document.addEventListener('mousedown', handleDocumentPointerDown)
    document.addEventListener('keydown', handleKeydown)
  } else {
    document.removeEventListener('mousedown', handleDocumentPointerDown)
    document.removeEventListener('keydown', handleKeydown)
  }
})

onUnmounted(() => {
  if (typeof document === 'undefined') return
  document.removeEventListener('mousedown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.device-selector {
  position: relative;
  display: inline-flex;
  z-index: 12;
}

.device-trigger {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  background: var(--callkit-control-bg, rgba(255, 255, 255, 0.18));
  transition: background 0.2s ease;
}

.device-trigger:hover {
  background: var(--callkit-control-hover-bg, rgba(255, 255, 255, 0.28));
}

.device-trigger:focus-visible {
  outline: 2px solid #60a5fa;
  outline-offset: 2px;
}

.device-trigger-icon {
  width: 22px;
  height: 22px;
}

.device-panel {
  position: absolute;
  bottom: calc(100% + 10px);
  right: 0;
  width: 248px;
  max-height: 340px;
  overflow-y: auto;
  padding: 10px;
  border-radius: 12px;
  background: var(--callkit-panel-bg, rgba(28, 28, 34, 0.97));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
  color: #f5f5f5;
  z-index: 20;
}

.device-section + .device-section {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.device-section-title {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.7;
  padding: 2px 6px 6px;
}

.device-hint {
  margin: 0;
  padding: 4px 6px 6px;
  font-size: 12px;
  opacity: 0.55;
}

.device-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 6px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.device-item:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
}

.device-item.is-active {
  color: #93c5fd;
}

.device-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.device-check {
  width: 14px;
  flex: none;
  font-size: 12px;
}

.device-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.device-footer {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.device-error {
  font-size: 12px;
  color: #fca5a5;
  flex: 1;
}

.device-refresh {
  flex: none;
  border: none;
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  color: #fff;
  background: rgba(255, 255, 255, 0.16);
  cursor: pointer;
}

.device-refresh:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
