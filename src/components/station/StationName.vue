<script setup lang="ts">
import { computed } from 'vue'
import { Plane } from 'lucide-vue-next'
import { useNetwork } from '@/stores/network'
import { landmarkOf } from '@/domain/landmarks'

/**
 * A station's official name, with its pictogram when it has one (the plane at Aeroport, chosen by
 * id). The pictogram sits after the name, at the size of the text and in its colour. It is
 * decorative: the name itself already says what it is, so what is read aloud stays the official
 * name.
 */
const props = defineProps<{ id: string; name?: string }>()
const network = useNetwork()
const label = computed(() => props.name ?? network.stationName(props.id))
const landmark = computed(() => landmarkOf(props.id))
</script>

<template>
  <span class="station-name"
    >{{ label
    }}<Plane
      v-if="landmark === 'airport'"
      class="station-name__icon"
      aria-hidden="true"
      data-landmark="airport"
  /></span>
</template>

<style scoped lang="scss">
.station-name__icon {
  display: inline-block;
  width: 0.95em;
  height: 0.95em;
  margin-left: 0.3em;
  vertical-align: -0.12em;
  stroke-width: 2;
}
</style>
