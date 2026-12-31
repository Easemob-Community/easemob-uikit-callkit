<template>
  <div v-if="participants.length" class="gcall-grid" :style="gridStyle">
    <div
      v-for="participant in participants"
      :key="participant.userId"
      class="gcall-grid-cell"
      :role="participants.length > 1 ? 'button' : undefined"
      :tabindex="participants.length > 1 ? 0 : undefined"
      @keydown.enter.prevent="emit('select', participant.userId)"
      @keydown.space.prevent="emit('select', participant.userId)"
    >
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

const gridStyle = computed(() => {
  const count = props.participants.length
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)))
  return {
    gridTemplateColumns: `repeat(${columns}, 1fr)`,
    gridTemplateRows: `repeat(${Math.ceil(count / columns)}, 1fr)`,
  }
})
</script>

<style scoped src="./VideoGrid.css"></style>
