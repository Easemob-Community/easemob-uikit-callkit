<template>
  <svg
    :width="width"
    :height="height"
    :viewBox="icon.viewBox"
    :fill="icon.filled ? color : 'none'"
    :stroke="icon.filled ? 'none' : color"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    v-html="icon.body"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CALL_KIT_ICONS, type CallKitIconDef } from './iconRegistry'

const props = withDefaults(
  defineProps<{
    name: string
    width?: number | string
    height?: number | string
    color?: string
  }>(),
  {
    width: 24,
    height: 24,
    color: 'currentColor',
  }
)

const fallback: CallKitIconDef = { viewBox: '0 0 24 24', body: '' }

const icon = computed(() => CALL_KIT_ICONS[props.name] || fallback)
</script>
