<script setup lang="ts">
/** Line plate: the line number on its approved colour, in Barlow Condensed (DESIGN.md, plate). */
defineProps<{ refLabel: string; color: string; textColor: string }>()
</script>

<template>
  <span class="plate tabular" :style="{ '--plate-bg': color, '--plate-fg': textColor }">{{
    refLabel
  }}</span>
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
  // Light colours (L1 yellow, L8 blue, L10 green) keep their edge on paper with an ink hairline.
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
  color: var(--plate-fg);
  font-family: var(--font-plate);
  font-size: 0.9375rem;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.01em;
}
</style>
