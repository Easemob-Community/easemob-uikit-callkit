<template>
  <div v-if="participants.length" class="group-main-layout">
    <div class="main-stage">
      <ParticipantTile
        v-if="mainParticipant"
        :participant="mainParticipant"
        :video-track="getVideoTrack(mainParticipant.userId)"
        selected
      />
      <div v-else class="main-empty">等待成员加入...</div>
    </div>
    <div v-if="thumbnails.length" class="thumbnail-strip">
      <button
        v-for="participant in thumbnails"
        :key="participant.userId"
        class="thumbnail-item"
        :class="{ 'is-active': participant.userId === mainParticipant?.userId }"
        type="button"
        @click="emit('select', participant.userId)"
      >
        <ParticipantTile
          :participant="participant"
          :video-track="getVideoTrack(participant.userId)"
        />
      </button>
    </div>
  </div>
  <div v-else class="main-empty">等待成员加入...</div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { GroupParticipantView } from '../../../store/groupCall'
import type { GroupVideoTrack } from '../../../composables/useParticipants'
import ParticipantTile from './ParticipantTile.vue'

const props = withDefaults(
  defineProps<{
    participants: GroupParticipantView[]
    selectedId?: string
    getVideoTrack: (userId: string) => GroupVideoTrack | null
  }>(),
  {
    selectedId: '',
  }
)

const emit = defineEmits<{
  select: [userId: string]
}>()

const mainParticipant = computed(() => {
  if (!props.participants.length) return null
  const selected = props.participants.find((p) => p.userId === props.selectedId)
  if (selected) return selected
  const withVideo = props.participants.find(
    (p) => p.isCameraOn && !!props.getVideoTrack(p.userId)
  )
  return withVideo || props.participants[0]
})

const thumbnails = computed(() =>
  props.participants.filter((p) => p.userId !== mainParticipant.value?.userId)
)
</script>

<style scoped>
.group-main-layout {
  display: flex;
  gap: 10px;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 12px;
  box-sizing: border-box;
}

.main-stage {
  flex: 1;
  min-width: 0;
  min-height: 0;
}

.thumbnail-strip {
  width: 148px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}

.thumbnail-item {
  width: 100%;
  height: 96px;
  flex-shrink: 0;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
  overflow: hidden;
}

.thumbnail-item.is-active {
  border-color: #6d5efc;
}

.main-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: rgba(255, 255, 255, 0.6);
  font-size: 14px;
}
</style>
