<template>
  <div v-if="participants.length" class="group-video-grid" :class="gridClass">
    <div v-for="participant in participants" :key="participant.userId" class="grid-item">
      <ParticipantTile
        :participant="participant"
        :video-track="getVideoTrack(participant.userId)"
        :selected="participant.userId === selectedId"
        @click="emit('select', participant.userId)"
      />
    </div>
  </div>
  <div v-else class="group-video-grid-empty">等待成员加入...</div>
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

const gridClass = computed(() => {
  const count = props.participants.length
  if (count >= 10) return 'count-many'
  return `count-${count}`
})
</script>

<style scoped src="./VideoGrid.css"></style>
