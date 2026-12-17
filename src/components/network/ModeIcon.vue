<script setup lang="ts">
import { TrainFrontTunnel, TramFront } from 'lucide-vue-next'
import type { LineMode } from '@/data/network'

/** Metro (a train in its tunnel) or tram: one icon per mode everywhere in the app. */
defineProps<{ mode: LineMode }>()
</script>

<template>
  <component :is="mode === 'metro' ? TrainFrontTunnel : TramFront" aria-hidden="true" />
</template>
