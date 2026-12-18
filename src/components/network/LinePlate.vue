<script setup lang="ts">
import { computed } from 'vue'
import { PLATE_TEXT, plateFill } from '@/domain/plate'

/**
 * Line plate: the line number, always white, in Barlow Condensed (DESIGN.md, plate). `color` is the
 * official line colour; the plate uses it, or its accessible shade when white would not read on it.
 */
const props = withDefaults(defineProps<{ refLabel: string; color: string; size?: 'md' | 'sm' }>(), {
  size: 'md',
})
const fill = computed(() => plateFill(props.color))
</script>

<template>
  <span
    class="plate tabular"
    :class="`plate--${size}`"
    :style="{ '--plate-bg': fill, '--plate-fg': PLATE_TEXT }"
    >{{ refLabel }}</span
  >
</template>

<style scoped lang="scss">
.plate {
  display: inline-grid;
  place-items: center;
  min-width: 1.75rem;
  height: 1.5rem;
  padding: 0 0.3rem;
  border-radius: var(--radius-plate);
  background: var(--plate-bg);
  color: var(--plate-fg);
  font-family: var(--font-plate);
  font-size: 0.9375rem;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.01em;
}

// Inline plates: search results, station cards, itinerary steps.
.plate--sm {
  min-width: 1.375rem;
  height: 1.125rem;
  padding: 0 0.25rem;
  font-size: 0.8125rem;
}
</style>
